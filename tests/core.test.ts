import assert from 'node:assert/strict';
import {
  buildBacklinksIndex,
  buildGraphData,
  computeBacklinks,
  extractInlineTags,
  extractWikilinks,
  getChildNotes,
  getEffectiveTags,
  isNewerVersion,
  parseBlocks,
  parseNoteMarkdown,
  searchNotes,
  serializeNoteMarkdown,
  toggleTodoAtLine,
  wouldCreateCycle,
} from '../src/core/markdown.ts';
import type { Note } from '../src/core/types.ts';

const sample: Note = {
  id: 'alpha-1',
  title: 'Alpha Note',
  parentId: null,
  notebook: 'Work',
  tags: ['core', 'demo'],
  body: '# Hello\n- [ ] Task one\n- Bullet item\n1. First step\nInline #hybrid and `ignore #code`\n```\n#notatag\n```\nSee [[Beta Note]] and [[Gamma Note|Gamma]].',
  created: '2026-12-21T10:00:00.000Z',
  updated: '2026-12-21T10:05:00.000Z',
  updatedAt: '2026-12-21T10:05:00.000Z',
  pinned: true,
  status: 'In Progress',
  dueDate: '2026-12-30',
  attachments: [
    {
      id: 'att-1',
      name: 'voice.webm',
      kind: 'audio',
      mimeType: 'audio/webm',
      path: 'attachments/alpha-1/voice.webm',
      created: '2026-12-21T10:02:00.000Z',
    },
  ],
};

// 1. Round-trip YAML frontmatter + Markdown serialization (including parentId & updatedAt)
const md = serializeNoteMarkdown(sample);
assert.ok(md.startsWith('---\n'));
assert.ok(md.includes('title: "Alpha Note"'));
assert.ok(md.includes('parentId: null'));
assert.ok(md.includes('updatedAt: "2026-12-21T10:05:00.000Z"'));
assert.ok(md.includes('notebook: "Work"'));
assert.ok(md.includes('tags: ["core", "demo"]'));

const parsed = parseNoteMarkdown(md);
assert.equal(parsed.id, sample.id);
assert.equal(parsed.title, sample.title);
assert.equal(parsed.parentId, null);
assert.equal(parsed.updatedAt, sample.updatedAt);
assert.equal(parsed.notebook, sample.notebook);
assert.deepEqual(parsed.tags, sample.tags);
assert.equal(parsed.pinned, true);
assert.equal(parsed.status, 'In Progress');
assert.equal(parsed.dueDate, '2026-12-30');
assert.equal(parsed.attachments.length, 1);
assert.equal(parsed.attachments[0].path, 'attachments/alpha-1/voice.webm');
assert.equal(parsed.body, sample.body);

// 2. Block-aware parser
const blocks = parseBlocks(sample.body);
assert.equal(blocks[0].type, 'heading');
assert.equal(blocks[0].level, 1);
assert.equal(blocks[1].type, 'todo');
assert.equal(blocks[1].checked, false);
assert.equal(blocks[2].type, 'bullet');
assert.equal(blocks[3].type, 'numbered');
assert.equal(blocks[3].order, 1);
assert.ok(blocks.some((b) => b.type === 'code'));

// 3. Inline #tag extraction (ignores code blocks and inline code)
assert.deepEqual(extractInlineTags(sample.body), ['hybrid']);
assert.deepEqual(getEffectiveTags(sample), ['core', 'demo', 'hybrid']);

// 4. Wikilinks + O(1) Backlinks index + Graph + Hierarchy
assert.deepEqual(extractWikilinks(sample.body), ['Beta Note', 'Gamma Note']);

const beta: Note = {
  ...sample,
  id: 'beta-1',
  title: 'Beta Note',
  parentId: 'alpha-1',
  tags: ['linked'],
  body: 'Links back to [[alpha note]]',
  attachments: [],
};
const index = buildBacklinksIndex([sample, beta]);
assert.equal(index.get('beta note')?.length, 1);
assert.equal(index.get('alpha note')?.length, 1);

const backlinks = computeBacklinks(beta, [sample, beta]);
assert.equal(backlinks.length, 1);
assert.equal(backlinks[0].id, 'alpha-1');

assert.equal(getChildNotes([sample, beta], null).length, 1);
assert.equal(getChildNotes([sample, beta], 'alpha-1')[0].id, 'beta-1');
assert.equal(wouldCreateCycle([sample, beta], 'alpha-1', 'beta-1'), true);
assert.equal(wouldCreateCycle([sample, beta], 'beta-1', 'alpha-1'), false);

const graph = buildGraphData([sample, beta]);
assert.equal(graph.nodes.length, 2);
assert.equal(graph.edges.length, 2);

// 5. Full-text search across title, body, frontmatter tags, and inline #tags
assert.equal(searchNotes([sample, beta], 'demo').length, 1);
assert.equal(searchNotes([sample, beta], '#hybrid').length, 1);
assert.equal(searchNotes([sample, beta], 'gamma').length, 1);
assert.equal(searchNotes([sample, beta], 'alpha note').length, 2);
assert.equal(searchNotes([sample, beta], 'nonexistent-xyz').length, 0);

// 6. Todo checkbox toggle
const toggled = toggleTodoAtLine(sample.body, 1);
assert.ok(toggled.includes('- [x] Task one'));
const untoggled = toggleTodoAtLine(toggled, 1);
assert.ok(untoggled.includes('- [ ] Task one'));

// 7. Semver check for in-app updater
assert.equal(isNewerVersion('1.1.0', '1.0.0'), true);
assert.equal(isNewerVersion('v1.0.1', '1.0.0'), true);
assert.equal(isNewerVersion('1.0.0', '1.0.0'), false);
assert.equal(isNewerVersion('0.9.9', '1.0.0'), false);

console.log('ALL CORE TESTS PASSED');
