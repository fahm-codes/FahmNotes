import type { Note, NoteAttachment, ParsedBlock, SlashCommandItem, TaskStatus } from './types.ts';

export const SLASH_COMMANDS: SlashCommandItem[] = [
  { id: 'h1', trigger: '/h1', label: 'Heading 1', description: 'Large section heading', snippet: '# ' },
  { id: 'h2', trigger: '/h2', label: 'Heading 2', description: 'Medium section heading', snippet: '## ' },
  { id: 'h3', trigger: '/h3', label: 'Heading 3', description: 'Small section heading', snippet: '### ' },
  { id: 'bullet', trigger: '/bullet', label: 'Bullet List', description: 'Unordered list item', snippet: '- ' },
  { id: 'numbered', trigger: '/numbered', label: 'Numbered List', description: 'Ordered list item', snippet: '1. ' },
  { id: 'todo', trigger: '/todo', label: 'To-do Checklist', description: 'Interactive checkbox item', snippet: '- [ ] ' },
  {
    id: 'code',
    trigger: '/code',
    label: 'Code Block',
    description: 'Syntax-styled code block',
    snippet: '```ts\n// code here\n```\n',
    cursorOffset: 6,
  },
  { id: 'callout', trigger: '/callout', label: 'Callout', description: 'Highlighted info callout', snippet: '> [!NOTE] ' },
  { id: 'quote', trigger: '/quote', label: 'Quote', description: 'Block quote', snippet: '> ' },
  { id: 'divider', trigger: '/divider', label: 'Divider', description: 'Horizontal rule', snippet: '\n---\n' },
  {
    id: 'table',
    trigger: '/table',
    label: 'Table',
    description: 'Markdown data table',
    snippet: '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| Item | Value | Notes |\n',
  },
];

export function slugify(input: string): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'untitled';
}

export function generateNoteId(title = 'note'): string {
  const slug = slugify(title).slice(0, 28);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${slug}-${Date.now().toString(36)}-${rand}`;
}

export function sanitizeYamlValue(value: string): string {
  return JSON.stringify(String(value ?? ''));
}

export function serializeNoteMarkdown(note: Note): string {
  const updatedAt = note.updatedAt || note.updated || new Date().toISOString();
  const tagsYaml =
    note.tags.length > 0
      ? `[${note.tags.map((t) => sanitizeYamlValue(t)).join(', ')}]`
      : '[]';

  const attLines =
    note.attachments.length > 0
      ? [
          'attachments:',
          ...note.attachments.map(
            (a) =>
              `  - id: ${sanitizeYamlValue(a.id)}\n    name: ${sanitizeYamlValue(a.name)}\n    kind: ${sanitizeYamlValue(a.kind)}\n    mimeType: ${sanitizeYamlValue(a.mimeType)}\n    path: ${sanitizeYamlValue(a.path)}\n    created: ${sanitizeYamlValue(a.created)}`
          ),
        ]
      : [];

  const frontmatter = [
    '---',
    `id: ${sanitizeYamlValue(note.id)}`,
    `title: ${sanitizeYamlValue(note.title)}`,
    `parentId: ${note.parentId ? sanitizeYamlValue(note.parentId) : 'null'}`,
    `notebook: ${sanitizeYamlValue(note.notebook)}`,
    `tags: ${tagsYaml}`,
    `created: ${sanitizeYamlValue(note.created)}`,
    `updatedAt: ${sanitizeYamlValue(updatedAt)}`,
    `updated: ${sanitizeYamlValue(updatedAt)}`,
    `pinned: ${note.pinned ? 'true' : 'false'}`,
    `status: ${sanitizeYamlValue(note.status)}`,
    `dueDate: ${sanitizeYamlValue(note.dueDate)}`,
    ...attLines,
    '---',
  ].join('\n');

  return `${frontmatter}\n\n${note.body.replace(/^\n+/, '')}`;
}

function unquoteYaml(raw: string): string {
  const trimmed = raw.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    try {
      if (trimmed.startsWith('"')) return JSON.parse(trimmed);
    } catch {
      // fall through
    }
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseInlineArray(raw: string): string[] {
  const inner = raw.trim();
  if (!inner.startsWith('[') || !inner.endsWith(']')) return [];
  const body = inner.slice(1, -1).trim();
  if (!body) return [];
  try {
    const parsed = JSON.parse(inner);
    if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
  } catch {
    // fallback simple split
  }
  return body
    .split(',')
    .map((s) => unquoteYaml(s).trim())
    .filter(Boolean);
}

const VALID_STATUSES: TaskStatus[] = ['Todo', 'In Progress', 'Done', 'Backlog'];

export function parseNoteMarkdown(markdown: string, fallbackId = 'note'): Note {
  const now = new Date().toISOString();
  const normalized = markdown.replace(/\r\n/g, '\n');

  let title = 'Untitled';
  let parentId: string | null = null;
  let notebook = 'Inbox';
  let tags: string[] = [];
  let created = now;
  let updatedAt = now;
  let pinned = false;
  let status: TaskStatus = 'Todo';
  let dueDate = '';
  let id = fallbackId;
  const attachments: NoteAttachment[] = [];
  let body = normalized;

  const fmMatch = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (fmMatch) {
    const lines = fmMatch[1].split('\n');
    body = fmMatch[2].replace(/^\n+/, '');

    let inAttachments = false;
    let currentAtt: Partial<NoteAttachment> | null = null;

    const flushAtt = () => {
      if (currentAtt && currentAtt.id && currentAtt.path) {
        attachments.push({
          id: currentAtt.id,
          name: currentAtt.name || 'attachment',
          kind: currentAtt.kind === 'audio' ? 'audio' : 'image',
          mimeType: currentAtt.mimeType || (currentAtt.kind === 'audio' ? 'audio/webm' : 'image/png'),
          path: currentAtt.path,
          created: currentAtt.created || now,
        });
      }
      currentAtt = null;
    };

    for (const line of lines) {
      if (inAttachments) {
        if (line.match(/^\s{2}-\s+/)) {
          flushAtt();
          currentAtt = {};
          const rest = line.replace(/^\s{2}-\s+/, '');
          const kv = rest.match(/^(\w+):\s*(.*)$/);
          if (kv) (currentAtt as Record<string, string>)[kv[1]] = unquoteYaml(kv[2]);
          continue;
        }
        if (line.match(/^\s{4}\w+:/)) {
          const kv = line.trim().match(/^(\w+):\s*(.*)$/);
          if (kv && currentAtt) (currentAtt as Record<string, string>)[kv[1]] = unquoteYaml(kv[2]);
          continue;
        }
        flushAtt();
        inAttachments = false;
      }

      const m = line.match(/^(\w+):\s*(.*)$/);
      if (!m) continue;
      const [, key, rawVal] = m;
      switch (key) {
        case 'id':
          id = unquoteYaml(rawVal) || fallbackId;
          break;
        case 'title':
          title = unquoteYaml(rawVal) || 'Untitled';
          break;
        case 'parentId': {
          const v = unquoteYaml(rawVal).trim();
          parentId = !v || v === 'null' ? null : v;
          break;
        }
        case 'notebook':
          notebook = unquoteYaml(rawVal) || 'Inbox';
          break;
        case 'tags':
          tags = parseInlineArray(rawVal);
          break;
        case 'created':
          created = unquoteYaml(rawVal) || now;
          break;
        case 'updatedAt':
        case 'updated':
          updatedAt = unquoteYaml(rawVal) || now;
          break;
        case 'pinned':
          pinned = rawVal.trim().toLowerCase() === 'true';
          break;
        case 'status': {
          const v = unquoteYaml(rawVal) as TaskStatus;
          status = VALID_STATUSES.includes(v) ? v : 'Todo';
          break;
        }
        case 'dueDate':
          dueDate = unquoteYaml(rawVal);
          break;
        case 'attachments':
          inAttachments = true;
          break;
      }
    }
    flushAtt();
  }

  return {
    id,
    title,
    parentId,
    notebook,
    tags,
    body,
    created,
    updated: updatedAt,
    updatedAt,
    pinned,
    status,
    dueDate,
    attachments,
  };
}

/** Parse Markdown body into Notion-style structured blocks. */
export function parseBlocks(body: string): ParsedBlock[] {
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim() || 'code';
      const start = i;
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      blocks.push({ type: 'code', lineIndex: start, lang, text: codeLines.join('\n') });
      i++;
      continue;
    }

    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const start = i;
      const headers = trimmed
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .trim()
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim())
        );
        i++;
      }
      blocks.push({ type: 'table', lineIndex: start, text: '', headers, rows });
      continue;
    }

    if (/^---+$/.test(trimmed)) {
      blocks.push({ type: 'divider', lineIndex: i, text: '' });
      i++;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      blocks.push({ type: 'heading', lineIndex: i, level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }

    const callout = line.match(/^>\s*\[!([A-Z]+)\]\s*(.*)$/);
    if (callout) {
      blocks.push({ type: 'callout', lineIndex: i, calloutType: callout[1], text: callout[2] });
      i++;
      continue;
    }

    if (line.startsWith('> ')) {
      blocks.push({ type: 'quote', lineIndex: i, text: line.slice(2) });
      i++;
      continue;
    }

    const todoMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s*(.*)$/);
    if (todoMatch) {
      blocks.push({
        type: 'todo',
        lineIndex: i,
        checked: todoMatch[1].toLowerCase() === 'x',
        text: todoMatch[2],
      });
      i++;
      continue;
    }

    const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/);
    if (bulletMatch) {
      blocks.push({ type: 'bullet', lineIndex: i, text: bulletMatch[1] });
      i++;
      continue;
    }

    const numberedMatch = line.match(/^\s*(\d+)\.\s+(.*)$/);
    if (numberedMatch) {
      blocks.push({ type: 'numbered', lineIndex: i, order: parseInt(numberedMatch[1], 10), text: numberedMatch[2] });
      i++;
      continue;
    }

    if (!trimmed) {
      blocks.push({ type: 'empty', lineIndex: i, text: '' });
      i++;
      continue;
    }

    blocks.push({ type: 'paragraph', lineIndex: i, text: line });
    i++;
  }

  return blocks;
}

/** Extract unique wikilink targets from markdown body (`[[Target]]` or `[[Target|Alias]]`). */
export function extractWikilinks(body: string): string[] {
  const regex = /\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g;
  const links = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    const target = match[1].trim();
    if (target) links.add(target);
  }
  return Array.from(links);
}

/** Automatically extract inline #tags from body, ignoring code blocks, inline code, and headings. */
export function extractInlineTags(body: string): string[] {
  const withoutFenced = body.replace(/```[\s\S]*?```/g, '');
  const withoutInlineCode = withoutFenced.replace(/`[^`\n]+`/g, '');
  const regex = /(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9_-]*)/g;
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(withoutInlineCode)) !== null) {
    found.add(match[1].toLowerCase());
  }
  return Array.from(found);
}

/** Combined frontmatter tags + auto-extracted inline #tags (deduplicated). */
export function getEffectiveTags(note: Pick<Note, 'tags' | 'body'>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of [...note.tags, ...extractInlineTags(note.body)]) {
    const clean = t.trim().replace(/^#/, '').toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

/** Build an O(1) backlinks index keyed by lowercase target note title. */
export function buildBacklinksIndex(notes: Note[]): Map<string, Note[]> {
  const index = new Map<string, Note[]>();
  for (const note of notes) {
    const links = extractWikilinks(note.body);
    for (const rawTarget of links) {
      const key = rawTarget.toLowerCase();
      if (key === note.title.trim().toLowerCase()) continue;
      const bucket = index.get(key) ?? [];
      if (!bucket.some((n) => n.id === note.id)) {
        bucket.push(note);
      }
      index.set(key, bucket);
    }
  }
  return index;
}

/** Compute backlinks: all other notes whose body contains [[note.title]] (case-insensitive). */
export function computeBacklinks(targetNote: Note, allNotes: Note[]): Note[] {
  const key = targetNote.title.trim().toLowerCase();
  if (!key) return [];
  return buildBacklinksIndex(allNotes).get(key) ?? [];
}

/** Hierarchy helper: returns direct child notes of parentId (or root notes when null). */
export function getChildNotes(notes: Note[], parentId: string | null): Note[] {
  const validIds = new Set(notes.map((n) => n.id));
  return notes
    .filter((n) => {
      if (parentId === null) {
        return !n.parentId || !validIds.has(n.parentId) || n.parentId === n.id;
      }
      return n.parentId === parentId && n.id !== parentId;
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
}

/** Hierarchy helper: prevents circular parentId assignments when nesting notes. */
export function wouldCreateCycle(notes: Note[], noteId: string, candidateParentId: string | null): boolean {
  if (!candidateParentId) return false;
  if (candidateParentId === noteId) return true;
  const byId = new Map(notes.map((n) => [n.id, n]));
  let curr: string | null = candidateParentId;
  const visited = new Set<string>();
  while (curr) {
    if (curr === noteId) return true;
    if (visited.has(curr)) return true;
    visited.add(curr);
    curr = byId.get(curr)?.parentId ?? null;
  }
  return false;
}

/** Global instant full-text search across title, body, notebook, frontmatter tags, and inline #tags. */
export function searchNotes(notes: Note[], query: string): Note[] {
  const q = query.trim().toLowerCase();
  if (!q) return notes;
  const terms = q.split(/\s+/).filter(Boolean);
  return notes.filter((n) => {
    const effTags = getEffectiveTags(n).map((t) => `#${t} ${t}`).join(' ');
    const haystack = `${n.title}\n${n.notebook}\n${effTags}\n${n.body}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
}

/** Build graph nodes and edges from notes and their [[wikilinks]]. */
export function buildGraphData(notes: Note[]) {
  const titleMap = new Map<string, Note>();
  for (const n of notes) {
    titleMap.set(n.title.trim().toLowerCase(), n);
  }

  const edgeKeys = new Set<string>();
  const edges: { source: string; target: string }[] = [];
  const degreeMap = new Map<string, number>();

  for (const n of notes) {
    degreeMap.set(n.id, degreeMap.get(n.id) ?? 0);
    const links = extractWikilinks(n.body);
    for (const link of links) {
      const target = titleMap.get(link.toLowerCase());
      if (!target || target.id === n.id) continue;
      const key = `${n.id}->${target.id}`;
      if (edgeKeys.has(key)) continue;
      edgeKeys.add(key);
      edges.push({ source: n.id, target: target.id });
      degreeMap.set(n.id, (degreeMap.get(n.id) ?? 0) + 1);
      degreeMap.set(target.id, (degreeMap.get(target.id) ?? 0) + 1);
    }
  }

  const count = Math.max(notes.length, 1);
  const nodes = notes.map((n, i) => {
    const angle = (i / count) * Math.PI * 2;
    const radius = Math.min(200, 60 + count * 18);
    return {
      id: n.id,
      title: n.title || 'Untitled',
      notebook: n.notebook,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
      degree: degreeMap.get(n.id) ?? 0,
      pinned: n.pinned,
    };
  });

  return { nodes, edges };
}

/** Toggle a specific checkbox line inside markdown body. */
export function toggleTodoAtLine(body: string, lineIndex: number): string {
  const lines = body.split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return body;
  const line = lines[lineIndex];
  if (/^(\s*[-*]\s+)\[ \]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[ \]/, '$1[x]');
  } else if (/^(\s*[-*]\s+)\[[xX]\]/.test(line)) {
    lines[lineIndex] = line.replace(/^(\s*[-*]\s+)\[[xX]\]/, '$1[ ]');
  }
  return lines.join('\n');
}

/** Compare semver versions: returns true if `latest` is strictly newer than `current`. */
export function isNewerVersion(latest: string, current: string): boolean {
  const clean = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const a = clean(latest);
  const b = clean(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}
