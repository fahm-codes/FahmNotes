import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug,
  Folder,
  Hash,
  LayoutGrid,
  Menu,
  Moon,
  Network,
  Pin,
  Search,
  Settings,
  Square,
  Sun,
  Table2,
  X,
} from 'lucide-react';
import { BlockEditor } from './components/BlockEditor';
import { DatabaseView } from './components/DatabaseView';
import { FeedbackModal } from './components/FeedbackModal';
import { GraphView } from './components/GraphView';
import { Logo } from './components/Logo';
import { QuickCapture } from './components/QuickCapture';
import { SettingsModal } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { checkGitHubUpdate, cleanupOldApks, subscribeShakeToReport } from './core/bridge';
import { generateNoteId, searchNotes } from './core/markdown';
import {
  deleteNoteAndFiles,
  loadAllNotes,
  loadSettings,
  saveAttachmentFile,
  saveNote,
  saveSettings,
} from './core/storage';
import type { AppSettings, Note } from './core/types';

type ActiveView = 'notes' | 'graph' | 'editor';
type FilterMode =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'notebook'; name: string }
  | { kind: 'tag'; name: string };

export function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeView, setActiveView] = useState<ActiveView>('notes');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>({ kind: 'all' });
  const [listLayout, setListLayout] = useState<'cards' | 'table'>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [feedbackState, setFeedbackState] = useState<{ open: boolean; byShake: boolean }>({
    open: false,
    byShake: false,
  });
  const [toast, setToast] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingForNoteId, setRecordingForNoteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageNoteIdRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Apply theme to root document
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0b0b0d' : '#f6f7f9');
    }
    saveSettings(settings);
  }, [settings]);

  // Initial vault load + cleanup old APK + optional background update metadata check
  useEffect(() => {
    loadAllNotes().then(setNotes);
    cleanupOldApks();
    if (settings.autoCheckUpdates) {
      checkGitHubUpdate(settings.repo)
        .then((info) => {
          if (info.available) {
            notify(`Update v${info.latestVersion} available in Settings`);
          }
        })
        .catch(() => {
          // silent offline-first failure
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Shake-to-Report (3 shakes)
  useEffect(() => {
    return subscribeShakeToReport(settings.shakeToReport, () => {
      setFeedbackState({ open: true, byShake: true });
    });
  }, [settings.shakeToReport]);

  const notebooks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      const nb = n.notebook || 'Inbox';
      counts.set(nb, (counts.get(nb) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  const filteredNotes = useMemo(() => {
    let list = notes;
    if (filter.kind === 'pinned') {
      list = list.filter((n) => n.pinned);
    } else if (filter.kind === 'notebook') {
      list = list.filter((n) => (n.notebook || 'Inbox') === filter.name);
    } else if (filter.kind === 'tag') {
      list = list.filter((n) => n.tags.includes(filter.name));
    }
    if (searchQuery.trim()) {
      list = searchNotes(list, searchQuery);
    }
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updated.localeCompare(a.updated);
    });
  }, [notes, filter, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const persistNote = useCallback(async (updated: Note) => {
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === updated.id);
      return exists ? prev.map((n) => (n.id === updated.id ? updated : n)) : [updated, ...prev];
    });
    await saveNote(updated);
  }, []);

  const createNote = useCallback(
    async (opts?: { title?: string; body?: string; tags?: string[]; notebook?: string }) => {
      const now = new Date().toISOString();
      const nb =
        opts?.notebook ?? (filter.kind === 'notebook' ? filter.name : 'Inbox');
      const title = opts?.title ?? 'Untitled Note';
      const newNote: Note = {
        id: generateNoteId(title),
        title,
        notebook: nb,
        tags: opts?.tags ?? (filter.kind === 'tag' ? [filter.name] : []),
        body: opts?.body ?? '',
        created: now,
        updated: now,
        pinned: false,
        status: 'Todo',
        dueDate: '',
        attachments: [],
      };
      await persistNote(newNote);
      setSelectedNoteId(newNote.id);
      setActiveView('editor');
      return newNote;
    },
    [filter, persistNote]
  );

  const handleOpenNoteByTitle = useCallback(
    async (title: string) => {
      const existing = notes.find((n) => n.title.toLowerCase() === title.trim().toLowerCase());
      if (existing) {
        setSelectedNoteId(existing.id);
        setActiveView('editor');
        return;
      }
      await createNote({ title: title.trim(), body: `# ${title.trim()}\n\n` });
    },
    [notes, createNote]
  );

  const handleDeleteNote = useCallback(
    async (note: Note) => {
      await deleteNoteAndFiles(note);
      setNotes((prev) => prev.filter((n) => n.id !== note.id));
      if (selectedNoteId === note.id) {
        setSelectedNoteId(null);
        setActiveView('notes');
      }
      notify('Deleted note and all associated private files.');
    },
    [selectedNoteId, notify]
  );

  // ---------- Image Attachment (private internal storage) ----------
  const triggerImagePick = async (noteId?: string) => {
    let targetId = noteId ?? selectedNoteId;
    if (!targetId) {
      const created = await createNote({ title: 'Image Note', tags: ['image'] });
      targetId = created.id;
    }
    pendingImageNoteIdRef.current = targetId;
    imageInputRef.current?.click();
  };

  const handleImageFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = pendingImageNoteIdRef.current;
    if (!file || !targetId) return;
    const targetNote = notes.find((n) => n.id === targetId);
    try {
      const att = await saveAttachmentFile(targetId, file, file.name, 'image');
      if (targetNote) {
        await persistNote({
          ...targetNote,
          attachments: [...targetNote.attachments, att],
          updated: new Date().toISOString(),
        });
      } else {
        // Newly created note may not yet be in state closure
        const latest = (await loadAllNotes()).find((n) => n.id === targetId);
        if (latest) {
          await persistNote({
            ...latest,
            attachments: [...latest.attachments, att],
            updated: new Date().toISOString(),
          });
        }
      }
      setSelectedNoteId(targetId);
      setActiveView('editor');
      notify('Image saved privately inside vault.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to attach image.');
    }
  };

  // ---------- Voice Note Recording (private internal storage) ----------
  const startVoiceRecording = async (noteId?: string) => {
    if (isRecording) {
      stopVoiceRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      let targetId = noteId ?? selectedNoteId;
      if (!targetId) {
        const created = await createNote({
          title: `Voice Note ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
          tags: ['voice'],
          body: 'Recorded audio note stored privately in FahmNotes.',
        });
        targetId = created.id;
      }
      setRecordingForNoteId(targetId);
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const ext = blob.type.includes('mp4') ? 'm4a' : 'webm';
        const att = await saveAttachmentFile(
          targetId!,
          blob,
          `voice-${Date.now().toString(36)}.${ext}`,
          'audio'
        );
        setNotes((prev) => {
          const found = prev.find((n) => n.id === targetId);
          if (!found) return prev;
          const updated: Note = {
            ...found,
            attachments: [...found.attachments, att],
            updated: new Date().toISOString(),
          };
          saveNote(updated);
          return prev.map((n) => (n.id === targetId ? updated : n));
        });
        setIsRecording(false);
        setRecordingForNoteId(null);
        setSelectedNoteId(targetId);
        setActiveView('editor');
        notify('Voice note saved privately.');
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch {
      notify('Microphone permission denied or unavailable.');
    }
  };

  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const filterTitle =
    filter.kind === 'all'
      ? 'All Notes'
      : filter.kind === 'pinned'
      ? 'Pinned Notes'
      : filter.kind === 'notebook'
      ? filter.name
      : `#${filter.name}`;

  const selectFilter = (next: FilterMode) => {
    setFilter(next);
    setActiveView('notes');
    setDrawerOpen(false);
  };

  return (
    <div className="app-shell">
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}

      {/* Hidden private image picker */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={handleImageFileSelected}
      />

      {drawerOpen && <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />}

      {/* Theme-Aware Navigation Drawer */}
      <aside className={`drawer${drawerOpen ? ' open' : ''}`} aria-label="Navigation drawer">
        <div className="drawer-header">
          <Logo size={32} />
          <div>
            <div className="drawer-brand">FahmNotes</div>
            <div className="drawer-brand-sub">Offline-First Vault</div>
          </div>
        </div>

        <div className="drawer-scroll">
          <button
            className={`drawer-item${activeView !== 'graph' && filter.kind === 'all' ? ' active' : ''}`}
            onClick={() => selectFilter({ kind: 'all' })}
          >
            <LayoutGrid size={17} /> All Notes <span className="drawer-count">{notes.length}</span>
          </button>
          <button
            className={`drawer-item${activeView !== 'graph' && filter.kind === 'pinned' ? ' active' : ''}`}
            onClick={() => selectFilter({ kind: 'pinned' })}
          >
            <Pin size={17} /> Pinned{' '}
            <span className="drawer-count">{notes.filter((n) => n.pinned).length}</span>
          </button>
          <button
            className={`drawer-item${activeView === 'graph' ? ' active' : ''}`}
            onClick={() => {
              setActiveView('graph');
              setDrawerOpen(false);
            }}
          >
            <Network size={17} /> Knowledge Graph
          </button>

          <div className="drawer-section-title">Notebooks</div>
          {notebooks.map(([name, count]) => (
            <button
              key={name}
              className={`drawer-item${
                activeView !== 'graph' && filter.kind === 'notebook' && filter.name === name
                  ? ' active'
                  : ''
              }`}
              onClick={() => selectFilter({ kind: 'notebook', name })}
            >
              <Folder size={16} /> {name} <span className="drawer-count">{count}</span>
            </button>
          ))}

          {tags.length > 0 && (
            <>
              <div className="drawer-section-title">Tags</div>
              {tags.map(([name, count]) => (
                <button
                  key={name}
                  className={`drawer-item${
                    activeView !== 'graph' && filter.kind === 'tag' && filter.name === name
                      ? ' active'
                      : ''
                  }`}
                  onClick={() => selectFilter({ kind: 'tag', name })}
                >
                  <Hash size={15} /> {name} <span className="drawer-count">{count}</span>
                </button>
              ))}
            </>
          )}
        </div>

        <div className="drawer-footer">
          <button
            className="drawer-item"
            onClick={() => {
              setFeedbackState({ open: true, byShake: false });
              setDrawerOpen(false);
            }}
          >
            <Bug size={16} /> Report &amp; Feedback
          </button>
          <button
            className="drawer-item"
            onClick={() => {
              setShowSettings(true);
              setDrawerOpen(false);
            }}
          >
            <Settings size={16} /> Settings &amp; About
          </button>
        </div>
      </aside>

      {/* Main Content Pane */}
      <main className="main-pane">
        <header className="topbar">
          <button
            className="icon-btn"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-label="Toggle menu"
            title="Menu"
          >
            <Menu size={20} />
          </button>

          <div className="search-box">
            <Search size={16} />
            <input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeView === 'editor') setActiveView('notes');
              }}
              placeholder="Search titles, body, #tags..."
              aria-label="Global search"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                style={{ display: 'inline-flex', color: 'var(--fg-muted)' }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="topbar-spacer" />

          <button
            className={`icon-btn${activeView === 'graph' ? ' active' : ''}`}
            onClick={() => setActiveView((v) => (v === 'graph' ? 'notes' : 'graph'))}
            title="Knowledge Graph View"
            aria-label="Knowledge Graph View"
          >
            <Network size={19} />
          </button>

          <button
            className="icon-btn"
            onClick={() =>
              setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
            }
            title="Toggle Dark / Light Mode"
            aria-label="Toggle theme"
          >
            {settings.theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>

          <button
            className="icon-btn"
            onClick={() => setShowSettings(true)}
            title="Settings & About"
            aria-label="Settings"
          >
            <Settings size={19} />
          </button>
        </header>

        {activeView === 'graph' ? (
          <GraphView
            notes={notes}
            theme={settings.theme}
            onSelectNote={(id) => {
              setSelectedNoteId(id);
              setActiveView('editor');
            }}
          />
        ) : activeView === 'editor' && selectedNote ? (
          <BlockEditor
            note={selectedNote}
            allNotes={notes}
            onChange={persistNote}
            onBack={() => setActiveView('notes')}
            onDelete={handleDeleteNote}
            onOpenNoteByTitle={handleOpenNoteByTitle}
            onAttachImage={() => triggerImagePick(selectedNote.id)}
            onStartVoice={() => startVoiceRecording(selectedNote.id)}
          />
        ) : (
          <div className="content-scroll">
            <div className="view-header">
              <div>
                <h1 className="view-title">{filterTitle}</h1>
                <div className="view-subtitle">
                  {filteredNotes.length} {filteredNotes.length === 1 ? 'note' : 'notes'} · Stored privately on-device
                </div>
              </div>

              <div className="pill-toggle" role="tablist" aria-label="View layout">
                <button
                  className={listLayout === 'cards' ? 'active' : ''}
                  onClick={() => setListLayout('cards')}
                  title="Cards view"
                >
                  <LayoutGrid size={14} /> Cards
                </button>
                <button
                  className={listLayout === 'table' ? 'active' : ''}
                  onClick={() => setListLayout('table')}
                  title="Database / Table view"
                >
                  <Table2 size={14} /> Table
                </button>
              </div>
            </div>

            {listLayout === 'table' ? (
              <DatabaseView
                notes={filteredNotes}
                onOpenNote={(n) => {
                  setSelectedNoteId(n.id);
                  setActiveView('editor');
                }}
                onUpdateNote={persistNote}
              />
            ) : filteredNotes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--fg-muted)' }}>
                No matching notes found. Tap <strong>+</strong> to capture a new note.
              </div>
            ) : (
              <div className="notes-grid">
                {filteredNotes.map((note) => (
                  <button
                    key={note.id}
                    className="note-card"
                    onClick={() => {
                      setSelectedNoteId(note.id);
                      setActiveView('editor');
                    }}
                  >
                    <div className="note-card-head">
                      <span className="note-card-title">{note.title || 'Untitled'}</span>
                      {note.pinned && <Pin size={14} color="var(--accent-2)" />}
                    </div>
                    <div className="note-card-excerpt">
                      {note.body.replace(/^#+\s*/gm, '').replace(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, '$1') ||
                        'Empty note...'}
                    </div>
                    <div className="note-card-meta">
                      <span className="notebook-badge">{note.notebook}</span>
                      {note.tags.slice(0, 3).map((t) => (
                        <span key={t} className="tag-chip">
                          #{t}
                        </span>
                      ))}
                      {note.attachments.length > 0 && (
                        <span style={{ marginLeft: 'auto' }}>{note.attachments.length} file(s)</span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quick-Capture "+" FAB on Home */}
      {activeView === 'notes' && (
        <QuickCapture
          onNewNote={() => createNote({ title: 'Untitled Note', body: '' })}
          onNewChecklist={() =>
            createNote({
              title: 'Checklist',
              body: '- [ ] First task\n- [ ] Second task\n- [ ] Third task\n',
              tags: ['checklist'],
            })
          }
          onVoiceNote={() => startVoiceRecording()}
          onAttachImage={() => triggerImagePick()}
        />
      )}

      {/* Active Voice Recording Indicator */}
      {isRecording && (
        <div className="recording-banner" role="status">
          <span className="rec-dot" />
          <span>Recording voice note{recordingForNoteId ? '...' : ''}</span>
          <button className="btn-primary" style={{ padding: '4px 10px' }} onClick={stopVoiceRecording}>
            <Square size={14} fill="currentColor" /> Stop &amp; Save
          </button>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          notes={notes}
          onUpdateSettings={setSettings}
          onOpenFeedback={() => setFeedbackState({ open: true, byShake: false })}
          onNotify={notify}
          onClose={() => setShowSettings(false)}
        />
      )}

      {feedbackState.open && (
        <FeedbackModal
          settings={settings}
          triggeredByShake={feedbackState.byShake}
          onUpdateToken={(token) => setSettings((s) => ({ ...s, githubToken: token }))}
          onNotify={notify}
          onClose={() => setFeedbackState({ open: false, byShake: false })}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
