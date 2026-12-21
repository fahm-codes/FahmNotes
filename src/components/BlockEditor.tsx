import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Columns,
  Eye,
  FilePlus2,
  FolderTree,
  ImagePlus,
  Link2,
  Mic,
  PenLine,
  Pin,
  PinOff,
  Square,
  Trash2,
} from 'lucide-react';
import {
  extractInlineTags,
  getChildNotes,
  parseBlocks,
  SLASH_COMMANDS,
  toggleTodoAtLine,
  wouldCreateCycle,
} from '../core/markdown';
import { deleteAttachmentFile, loadAttachmentUrl } from '../core/storage';
import type { Note, NoteAttachment, TaskStatus } from '../core/types';

interface BlockEditorProps {
  note: Note;
  allNotes: Note[];
  backlinks: Note[];
  saveState: 'saved' | 'saving';
  onChange: (updated: Note) => void;
  onBack: () => void;
  onDelete: (note: Note) => void;
  onOpenNoteById: (id: string) => void;
  onOpenNoteByTitle: (title: string) => void;
  onCreateSubPage: (parent: Note) => void;
  onAttachImage: () => void;
  onStartVoice: () => void;
}

type EditorMode = 'split' | 'edit' | 'preview';

export function BlockEditor({
  note,
  allNotes,
  backlinks,
  saveState,
  onChange,
  onBack,
  onDelete,
  onOpenNoteById,
  onOpenNoteByTitle,
  onCreateSubPage,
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

  const inlineTags = useMemo(
    () => extractInlineTags(note.body).filter((t) => !note.tags.map((x) => x.toLowerCase()).includes(t)),
    [note.body, note.tags]
  );

  const childPages = useMemo(() => getChildNotes(allNotes, note.id), [allNotes, note.id]);

  const parentCandidates = useMemo(
    () => allNotes.filter((n) => n.id !== note.id && !wouldCreateCycle(allNotes, note.id, n.id)),
    [allNotes, note.id]
  );

  const parsedBlocks = useMemo(() => parseBlocks(note.body), [note.body]);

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
    const now = new Date().toISOString();
    onChange({ ...note, [key]: value, updated: now, updatedAt: now });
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

  const renderMarkdown = () =>
    parsedBlocks.map((block, idx) => {
      const k = `${block.type}-${block.lineIndex}-${idx}`;
      switch (block.type) {
        case 'code':
          return (
            <div key={k} className="code-block">
              <div className="code-lang">{block.lang || 'code'}</div>
              <pre style={{ margin: 0 }}>{block.text}</pre>
            </div>
          );
        case 'table':
          return (
            <div key={k} className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    {(block.headers ?? []).map((h, hi) => (
                      <th key={hi}>{renderInline(h, `${k}-th-${hi}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(block.rows ?? []).map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => (
                        <td key={ci}>{renderInline(cell, `${k}-td-${ri}-${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        case 'divider':
          return <hr key={k} />;
        case 'heading':
          if (block.level === 1) return <h1 key={k}>{renderInline(block.text, k)}</h1>;
          if (block.level === 2) return <h2 key={k}>{renderInline(block.text, k)}</h2>;
          return <h3 key={k}>{renderInline(block.text, k)}</h3>;
        case 'callout':
          return (
            <div key={k} className="callout-box">
              <strong>{block.calloutType}:</strong> {renderInline(block.text, k)}
            </div>
          );
        case 'quote':
          return <blockquote key={k}>{renderInline(block.text, k)}</blockquote>;
        case 'todo':
          return (
            <div
              key={k}
              className={`todo-row${block.checked ? ' done' : ''}`}
              onClick={() => updateField('body', toggleTodoAtLine(note.body, block.lineIndex))}
            >
              {block.checked ? <CheckSquare size={16} /> : <Square size={16} />}
              <span>{renderInline(block.text, k)}</span>
            </div>
          );
        case 'bullet':
          return (
            <div key={k} style={{ display: 'flex', gap: 8, margin: '3px 0', paddingLeft: 6 }}>
              <span style={{ color: 'var(--accent)' }}>•</span>
              <span>{renderInline(block.text, k)}</span>
            </div>
          );
        case 'numbered':
          return (
            <div key={k} style={{ display: 'flex', gap: 8, margin: '3px 0', paddingLeft: 6 }}>
              <span style={{ color: 'var(--fg-muted)', minWidth: 18 }}>{block.order}.</span>
              <span>{renderInline(block.text, k)}</span>
            </div>
          );
        case 'empty':
          return <div key={k} style={{ height: 8 }} />;
        default:
          return <p key={k}>{renderInline(block.text, k)}</p>;
      }
    });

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
          style={{ width: 125 }}
        />

        <select
          className="db-select"
          value={note.parentId ?? ''}
          onChange={(e) => updateField('parentId', e.target.value || null)}
          title="Parent page (nested hierarchy)"
          style={{ maxWidth: 150 }}
        >
          <option value="">Root page</option>
          {parentCandidates.map((p) => (
            <option key={p.id} value={p.id}>
              ↳ {p.title || 'Untitled'}
            </option>
          ))}
        </select>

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

        <span style={{ fontSize: 11.5, color: 'var(--fg-muted)' }}>
          {saveState === 'saving' ? 'Saving...' : 'Saved'}
        </span>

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

      {/* Tags Row (frontmatter + auto-extracted inline #tags) */}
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
        {inlineTags.map((tag) => (
          <span key={`inline-${tag}`} className="tag-chip" title="Auto-extracted inline #tag">
            #{tag}
          </span>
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

      {/* Nested Sub-Pages (parentId hierarchy) */}
      <div className="backlinks-panel">
        <div className="backlinks-title">
          <FolderTree size={14} />
          Sub-pages ({childPages.length})
          <button
            type="button"
            className="tag-chip"
            style={{ marginLeft: 'auto', textTransform: 'none', letterSpacing: 0 }}
            onClick={() => onCreateSubPage(note)}
          >
            <FilePlus2 size={12} /> New Sub-page
          </button>
        </div>
        {childPages.length === 0 ? (
          <div style={{ fontSize: 12.5, color: 'var(--fg-muted)' }}>
            No nested sub-pages under this note yet.
          </div>
        ) : (
          <div className="backlinks-list">
            {childPages.map((child) => (
              <button
                key={child.id}
                className="backlink-chip"
                onClick={() => onOpenNoteById(child.id)}
              >
                <span>{child.title || 'Untitled'}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Automatic Backlinks Section (O(1) Backlinks Index) */}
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
                onClick={() => onOpenNoteById(bl.id)}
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
