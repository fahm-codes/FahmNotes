import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Columns,
  Eye,
  ImagePlus,
  Link2,
  Mic,
  PenLine,
  Pin,
  PinOff,
  Square,
  Trash2,
} from 'lucide-react';
import { computeBacklinks, SLASH_COMMANDS, toggleTodoAtLine } from '../core/markdown';
import { deleteAttachmentFile, loadAttachmentUrl } from '../core/storage';
import type { Note, NoteAttachment, TaskStatus } from '../core/types';

interface BlockEditorProps {
  note: Note;
  allNotes: Note[];
  onChange: (updated: Note) => void;
  onBack: () => void;
  onDelete: (note: Note) => void;
  onOpenNoteByTitle: (title: string) => void;
  onAttachImage: () => void;
  onStartVoice: () => void;
}

type EditorMode = 'split' | 'edit' | 'preview';

export function BlockEditor({
  note,
  allNotes,
  onChange,
  onBack,
  onDelete,
  onOpenNoteByTitle,
  onAttachImage,
  onStartVoice,
}: BlockEditorProps) {
  const [mode, setMode] = useState<EditorMode>('split');
  const [tagDraft, setTagDraft] = useState('');
  const [slashQuery, setSlashQuery] = useState<string | null>(null);
  const [slashStart, setSlashStart] = useState(0);
  const [slashIndex, setSlashIndex] = useState(0);
  const [wikiQuery, setWikiQuery] = useState<string | null>(null);
  const [wikiStart, setWikiStart] = useState(0);
  const [wikiIndex, setWikiIndex] = useState(0);
  const [attUrls, setAttUrls] = useState<Record<string, string>>({});
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const backlinks = useMemo(() => computeBacklinks(note, allNotes), [note, allNotes]);

  const filteredSlash = useMemo(() => {
    if (slashQuery === null) return [];
    const q = slashQuery.toLowerCase();
    return SLASH_COMMANDS.filter(
      (c) => c.trigger.toLowerCase().includes(q) || c.label.toLowerCase().includes(q)
    );
  }, [slashQuery]);

  const filteredWiki = useMemo(() => {
    if (wikiQuery === null) return [];
    const q = wikiQuery.toLowerCase();
    return allNotes
      .filter((n) => n.id !== note.id && n.title.toLowerCase().includes(q))
      .slice(0, 8);
  }, [wikiQuery, allNotes, note.id]);

  // Load private attachment object URLs
  useEffect(() => {
    let cancelled = false;
    const created: string[] = [];
    async function load() {
      const next: Record<string, string> = {};
      for (const att of note.attachments) {
        const url = await loadAttachmentUrl(att);
        if (url) {
          created.push(url);
          next[att.id] = url;
        }
      }
      if (!cancelled) setAttUrls(next);
    }
    load();
    return () => {
      cancelled = true;
      for (const u of created) URL.revokeObjectURL(u);
    };
  }, [note.attachments]);

  const updateField = <K extends keyof Note>(key: K, value: Note[K]) => {
    onChange({ ...note, [key]: value, updated: new Date().toISOString() });
  };

  const detectTriggers = (text: string, caret: number) => {
    const before = text.slice(0, caret);

    // Check [[wikilink trigger first
    const wikiMatch = before.match(/\[\[([^\]\n]*)$/);
    if (wikiMatch) {
      setWikiQuery(wikiMatch[1]);
      setWikiStart(caret - wikiMatch[0].length);
      setWikiIndex(0);
      setSlashQuery(null);
      return;
    }
    setWikiQuery(null);

    // Check /slash trigger at start of line or after whitespace
    const slashMatch = before.match(/(?:^|\s)(\/[a-zA-Z0-9]*)$/);
    if (slashMatch) {
      setSlashQuery(slashMatch[1]);
      setSlashStart(caret - slashMatch[1].length);
      setSlashIndex(0);
      return;
    }
    setSlashQuery(null);
  };

  const applySlashCommand = (cmdIndex: number) => {
    const cmd = filteredSlash[cmdIndex];
    const el = textareaRef.current;
    if (!cmd || !el) return;
    const caret = el.selectionStart;
    const before = note.body.slice(0, slashStart);
    const after = note.body.slice(caret);
    const nextBody = `${before}${cmd.snippet}${after}`;
    updateField('body', nextBody);
    setSlashQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      const pos = slashStart + (cmd.cursorOffset ?? cmd.snippet.length);
      el.setSelectionRange(pos, pos);
    });
  };

  const applyWikilink = (targetTitle: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const caret = el.selectionStart;
    const before = note.body.slice(0, wikiStart);
    const after = note.body.slice(caret);
    const inserted = `[[${targetTitle}]]`;
    updateField('body', `${before}${inserted}${after}`);
    setWikiQuery(null);
    requestAnimationFrame(() => {
      el.focus();
      const pos = wikiStart + inserted.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashQuery !== null && filteredSlash.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % filteredSlash.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applySlashCommand(slashIndex);
        return;
      }
      if (e.key === 'Escape') {
        setSlashQuery(null);
        return;
      }
    }

    if (wikiQuery !== null && filteredWiki.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setWikiIndex((i) => (i + 1) % filteredWiki.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setWikiIndex((i) => (i - 1 + filteredWiki.length) % filteredWiki.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyWikilink(filteredWiki[wikiIndex].title);
        return;
      }
      if (e.key === 'Escape') {
        setWikiQuery(null);
        return;
      }
    }
  };

  const handleAddTag = () => {
    const clean = tagDraft.trim().replace(/^#/, '');
    if (!clean) return;
    if (!note.tags.includes(clean)) {
      updateField('tags', [...note.tags, clean]);
    }
    setTagDraft('');
  };

  const handleRemoveTag = (tag: string) => {
    updateField(
      'tags',
      note.tags.filter((t) => t !== tag)
    );
  };

  const handleRemoveAttachment = async (att: NoteAttachment) => {
    await deleteAttachmentFile(att.path);
    updateField(
      'attachments',
      note.attachments.filter((a) => a.id !== att.id)
    );
  };

  // ---------- Lightweight Live Markdown Renderer ----------
  const renderInline = (text: string, keyPrefix: string) => {
    const tokens = text.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
    return tokens.map((tok, i) => {
      const k = `${keyPrefix}-${i}`;
      if (tok.startsWith('[[') && tok.endsWith(']]')) {
        const inner = tok.slice(2, -2);
        const [target, alias] = inner.split('|');
        return (
          <button
            key={k}
            type="button"
            className="wikilink-btn"
            onClick={() => onOpenNoteByTitle(target.trim())}
          >
            {alias?.trim() || target.trim()}
          </button>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**')) {
        return <strong key={k}>{tok.slice(2, -2)}</strong>;
      }
      if (tok.startsWith('*') && tok.endsWith('*')) {
        return <em key={k}>{tok.slice(1, -1)}</em>;
      }
      if (tok.startsWith('`') && tok.endsWith('`')) {
        return (
          <code key={k} className="inline-code">
            {tok.slice(1, -1)}
          </code>
        );
      }
      return <span key={k}>{tok}</span>;
    });
  };

  const renderMarkdown = () => {
    const lines = note.body.split('\n');
    const blocks: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim() || 'code';
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        blocks.push(
          <div key={`code-${i}`} className="code-block">
            <div className="code-lang">{lang}</div>
            <pre style={{ margin: 0 }}>{codeLines.join('\n')}</pre>
          </div>
        );
        i++;
        continue;
      }

      // Markdown table
      if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
        const headers = line
          .trim()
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
        blocks.push(
          <div key={`tbl-${i}`} className="md-table-wrap">
            <table className="md-table">
              <thead>
                <tr>
                  {headers.map((h, hi) => (
                    <th key={hi}>{renderInline(h, `th-${i}-${hi}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci}>{renderInline(cell, `td-${i}-${ri}-${ci}`)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Divider
      if (/^---+$/.test(line.trim())) {
        blocks.push(<hr key={`hr-${i}`} />);
        i++;
        continue;
      }

      // Headings
      if (line.startsWith('### ')) {
        blocks.push(<h3 key={`h3-${i}`}>{renderInline(line.slice(4), `h3-${i}`)}</h3>);
        i++;
        continue;
      }
      if (line.startsWith('## ')) {
        blocks.push(<h2 key={`h2-${i}`}>{renderInline(line.slice(3), `h2-${i}`)}</h2>);
        i++;
        continue;
      }
      if (line.startsWith('# ')) {
        blocks.push(<h1 key={`h1-${i}`}>{renderInline(line.slice(2), `h1-${i}`)}</h1>);
        i++;
        continue;
      }

      // Callout
      const callout = line.match(/^>\s*\[!([A-Z]+)\]\s*(.*)$/);
      if (callout) {
        blocks.push(
          <div key={`co-${i}`} className="callout-box">
            <strong>{callout[1]}:</strong> {renderInline(callout[2], `co-${i}`)}
          </div>
        );
        i++;
        continue;
      }

      // Quote
      if (line.startsWith('> ')) {
        blocks.push(<blockquote key={`q-${i}`}>{renderInline(line.slice(2), `q-${i}`)}</blockquote>);
        i++;
        continue;
      }

      // Checkbox / todo
      const todoMatch = line.match(/^(\s*[-*]\s+)\[([ xX])\]\s*(.*)$/);
      if (todoMatch) {
        const done = todoMatch[2].toLowerCase() === 'x';
        const lineIdx = i;
        blocks.push(
          <div
            key={`td-${i}`}
            className={`todo-row${done ? ' done' : ''}`}
            onClick={() => updateField('body', toggleTodoAtLine(note.body, lineIdx))}
          >
            {done ? <CheckSquare size={16} /> : <Square size={16} />}
            <span>{renderInline(todoMatch[3], `todo-${i}`)}</span>
          </div>
        );
        i++;
        continue;
      }

      if (!line.trim()) {
        blocks.push(<div key={`sp-${i}`} style={{ height: 8 }} />);
        i++;
        continue;
      }

      blocks.push(<p key={`p-${i}`}>{renderInline(line, `p-${i}`)}</p>);
      i++;
    }

    return blocks;
  };

  return (
    <div className="editor-shell">
      <div className="editor-meta-bar">
        <button className="icon-btn" onClick={onBack} title="Back to notes" aria-label="Back to notes">
          <ArrowLeft size={19} />
        </button>

        <input
          className="meta-input"
          value={note.notebook}
          onChange={(e) => updateField('notebook', e.target.value)}
          placeholder="Notebook"
          title="Notebook"
          style={{ width: 130 }}
        />

        <select
          className="db-select"
          value={note.status}
          onChange={(e) => updateField('status', e.target.value as TaskStatus)}
          title="Status"
        >
          <option value="Todo">Todo</option>
          <option value="In Progress">In Progress</option>
          <option value="Done">Done</option>
          <option value="Backlog">Backlog</option>
        </select>

        <input
          className="db-date"
          type="date"
          value={note.dueDate}
          onChange={(e) => updateField('dueDate', e.target.value)}
          title="Due date"
        />

        <div className="topbar-spacer" />

        <div className="pill-toggle" role="tablist" aria-label="Editor mode">
          <button
            className={mode === 'edit' ? 'active' : ''}
            onClick={() => setMode('edit')}
            title="Edit"
          >
            <PenLine size={13} />
          </button>
          <button
            className={mode === 'split' ? 'active' : ''}
            onClick={() => setMode('split')}
            title="Split preview"
          >
            <Columns size={13} />
          </button>
          <button
            className={mode === 'preview' ? 'active' : ''}
            onClick={() => setMode('preview')}
            title="Preview"
          >
            <Eye size={13} />
          </button>
        </div>

        <button className="icon-btn" onClick={onAttachImage} title="Attach image" aria-label="Attach image">
          <ImagePlus size={18} />
        </button>
        <button className="icon-btn" onClick={onStartVoice} title="Record voice note" aria-label="Record voice note">
          <Mic size={18} />
        </button>
        <button
          className={`icon-btn${note.pinned ? ' active' : ''}`}
          onClick={() => updateField('pinned', !note.pinned)}
          title={note.pinned ? 'Unpin note' : 'Pin note'}
          aria-label="Toggle pin"
        >
          {note.pinned ? <PinOff size={18} /> : <Pin size={18} />}
        </button>
        <button
          className="icon-btn danger"
          onClick={() => onDelete(note)}
          title="Delete note and its private files"
          aria-label="Delete note"
        >
          <Trash2 size={18} />
        </button>
      </div>

      {/* Tags Row */}
      <div className="editor-meta-bar" style={{ marginBottom: 8 }}>
        {note.tags.map((tag) => (
          <button
            key={tag}
            className="tag-chip"
            onClick={() => handleRemoveTag(tag)}
            title="Click to remove tag"
          >
            #{tag} ×
          </button>
        ))}
        <input
          className="meta-input"
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              handleAddTag();
            }
          }}
          onBlur={handleAddTag}
          placeholder="+ add tag"
          style={{ width: 100 }}
        />
      </div>

      <input
        className="editor-title-input"
        value={note.title}
        onChange={(e) => updateField('title', e.target.value)}
        placeholder="Note title..."
      />

      <div className={`editor-split${mode === 'split' ? ' both' : ''}`}>
        {mode !== 'preview' && (
          <div className="editor-textarea-wrap">
            <textarea
              ref={textareaRef}
              className="editor-textarea"
              value={note.body}
              onChange={(e) => {
                updateField('body', e.target.value);
                detectTriggers(e.target.value, e.target.selectionStart);
              }}
              onClick={(e) => detectTriggers(note.body, e.currentTarget.selectionStart)}
              onKeyDown={handleKeyDown}
              placeholder="Write in Markdown... Type / for slash commands or [[ for wikilinks"
            />

            {slashQuery !== null && filteredSlash.length > 0 && (
              <div className="popup-menu" role="listbox" aria-label="Slash commands">
                {filteredSlash.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    className={`popup-item${idx === slashIndex ? ' active' : ''}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applySlashCommand(idx);
                    }}
                  >
                    <span className="popup-item-title">
                      {cmd.trigger} — {cmd.label}
                    </span>
                    <span className="popup-item-sub">{cmd.description}</span>
                  </button>
                ))}
              </div>
            )}

            {wikiQuery !== null && (
              <div className="popup-menu" role="listbox" aria-label="Wikilink suggestions">
                {filteredWiki.length > 0 ? (
                  filteredWiki.map((n, idx) => (
                    <button
                      key={n.id}
                      type="button"
                      className={`popup-item${idx === wikiIndex ? ' active' : ''}`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyWikilink(n.title);
                      }}
                    >
                      <span className="popup-item-title">{n.title}</span>
                      <span className="popup-item-sub">{n.notebook}</span>
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    className="popup-item active"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      applyWikilink(wikiQuery.trim() || 'New Note');
                    }}
                  >
                    <span className="popup-item-title">Create [[{wikiQuery.trim() || 'New Note'}]]</span>
                    <span className="popup-item-sub">Link to a new note</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {mode !== 'edit' && <div className="preview-pane">{renderMarkdown()}</div>}
      </div>

      {/* Private Attachments (Images & Voice Notes) */}
      {note.attachments.length > 0 && (
        <div className="attachments-grid">
          {note.attachments.map((att) => {
            const url = attUrls[att.id];
            return (
              <div key={att.id} className="attachment-card">
                {att.kind === 'image' && url && <img src={url} alt={att.name} />}
                {att.kind === 'audio' && url && <audio controls src={url} />}
                {!url && <div style={{ fontSize: 12, color: 'var(--fg-muted)' }}>Loading private file...</div>}
                <div className="attachment-foot">
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {att.name}
                  </span>
                  <button
                    className="icon-btn danger"
                    style={{ width: 28, height: 28 }}
                    onClick={() => handleRemoveAttachment(att)}
                    title="Permanently delete attachment"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Automatic Backlinks Section */}
      <div className="backlinks-panel">
        <div className="backlinks-title">
          <Link2 size={14} />
          Backlinks ({backlinks.length})
        </div>
        {backlinks.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--fg-muted)' }}>
            No other notes link to [[{note.title || 'Untitled'}]] yet.
          </div>
        ) : (
          <div className="backlinks-list">
            {backlinks.map((bl) => (
              <button
                key={bl.id}
                className="backlink-chip"
                onClick={() => onOpenNoteByTitle(bl.title)}
              >
                <span>{bl.title}</span>
                <span className="notebook-badge">{bl.notebook}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
