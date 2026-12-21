import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug,
  FileText,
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
import {
  buildBacklinksIndex,
  generateNoteId,
  getChildNotes,
  getEffectiveTags,
  searchNotes,
} from './core/markdown';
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

const AUTOSAVE_DEBOUNCE_MS = 600;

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
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingForNoteId, setRecordingForNoteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImageNoteIdRef = useRef<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const pendingSavesRef = useRef<Map<string, Note>>(new Map());
  const saveTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Flush any debounced note saves immediately (prevents data loss on close/switch)
  const flushPendingSaves = useCallback(async () => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const batch = Array.from(pendingSavesRef.current.values());
    if (batch.length === 0) return;
    pendingSavesRef.current.clear();
    await Promise.all(batch.map((n) => saveNote(n)));
    setSaveState('saved');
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

  // Flush debounced writes on tab hide / window close
  useEffect(() => {
    const onUnload = () => {
      void flushPendingSaves();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') void flushPendingSaves();
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('visibilitychange', onVisibility);
      void flushPendingSaves();
    };
  }, [flushPendingSaves]);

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
      for (const t of getEffectiveTags(n)) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes]);

  const backlinksIndex = useMemo(() => buildBacklinksIndex(notes), [notes]);

  const filteredNotes = useMemo(() => {
    let list = notes;
    if (filter.kind === 'pinned') {
      list = list.filter((n) => n.pinned);
    } else if (filter.kind === 'notebook') {
      list = list.filter((n) => (n.notebook || 'Inbox') === filter.name);
    } else if (filter.kind === 'tag') {
      list = list.filter((n) => getEffectiveTags(n).includes(filter.name));
    }
    if (searchQuery.trim()) {
      list = searchNotes(list, searchQuery);
    }
    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.updatedAt || b.updated).localeCompare(a.updatedAt || a.updated);
    });
  }, [notes, filter, searchQuery]);

  const selectedNote = useMemo(
    () => notes.find((n) => n.id === selectedNoteId) ?? null,
    [notes, selectedNoteId]
  );

  const selectedBacklinks = useMemo(() => {
    if (!selectedNote) return [];
    const key = selectedNote.title.trim().toLowerCase();
    return key ? backlinksIndex.get(key) ?? [] : [];
  }, [backlinksIndex, selectedNote]);

  // Immediate save (used for note creation, attachment attach, delete)
  const persistNoteNow = useCallback(async (updated: Note) => {
    pendingSavesRef.current.delete(updated.id);
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === updated.id);
      return exists ? prev.map((n) => (n.id === updated.id ? updated : n)) : [updated, ...prev];
    });
    await saveNote(updated);
    setSaveState('saved');
  }, []);

  // Debounced auto-save (600ms) for smooth typing without manual save buttons
  const schedulePersistNote = useCallback(
    (updated: Note) => {
      setNotes((prev) => {
        const exists = prev.some((n) => n.id === updated.id);
        return exists ? prev.map((n) => (n.id === updated.id ? updated : n)) : [updated, ...prev];
      });
      pendingSavesRef.current.set(updated.id, updated);
      setSaveState('saving');
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        void flushPendingSaves();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [flushPendingSaves]
  );

  const createNote = useCallback(
    async (opts?: {
      title?: string;
      body?: string;
      tags?: string[];
      notebook?: string;
      parentId?: string | null;
    }) => {
      await flushPendingSaves();
      const now = new Date().toISOString();
      const nb = opts?.notebook ?? (filter.kind === 'notebook' ? filter.name : 'Inbox');
      const title = opts?.title ?? 'Untitled Note';
      const newNote: Note = {
        id: generateNoteId(title),
        title,
        parentId: opts?.parentId ?? null,
        notebook: nb,
        tags: opts?.tags ?? (filter.kind === 'tag' ? [filter.name] : []),
        body: opts?.body ?? '',
        created: now,
        updated: now,
        updatedAt: now,
        pinned: false,
        status: 'Todo',
        dueDate: '',
        attachments: [],
      };
      await persistNoteNow(newNote);
      setSelectedNoteId(newNote.id);
      setActiveView('editor');
      return newNote;
    },
    [filter, flushPendingSaves, persistNoteNow]
  );

  const handleOpenNoteById = useCallback(
    async (id: string) => {
      await flushPendingSaves();
      setSelectedNoteId(id);
      setActiveView('editor');
      setDrawerOpen(false);
    },
    [flushPendingSaves]
  );

  const handleOpenNoteByTitle = useCallback(
    async (title: string) => {
      const cleanTitle = title.trim();
      const existing = notes.find((n) => n.title.toLowerCase() === cleanTitle.toLowerCase());
      if (existing) {
        await handleOpenNoteById(existing.id);
        return;
      }
      const shouldCreate = window.confirm(`"${cleanTitle}" does not exist yet. Create this note now?`);
      if (shouldCreate) {
        await createNote({ title: cleanTitle, body: `# ${cleanTitle}\n\n` });
      }
    },
    [notes, handleOpenNoteById, createNote]
  );

  const handleCreateSubPage = useCallback(
    async (parent: Note) => {
      await createNote({
        title: 'Untitled Sub-page',
        notebook: parent.notebook,
        parentId: parent.id,
        body: `Parent: [[${parent.title || 'Untitled'}]]\n\n`,
      });
    },
    [createNote]
  );

  const handleDeleteNote = useCallback(
    async (note: Note) => {
      pendingSavesRef.current.delete(note.id);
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
      const now = new Date().toISOString();
      if (targetNote) {
        await persistNoteNow({
          ...targetNote,
          attachments: [...targetNote.attachments, att],
          updated: now,
          updatedAt: now,
        });
      } else {
        const latest = (await loadAllNotes()).find((n) => n.id === targetId);
        if (latest) {
          await persistNoteNow({
            ...latest,
            attachments: [...latest.attachments, att],
            updated: now,
            updatedAt: now,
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
        const now = new Date().toISOString();
        setNotes((prev) => {
          const found = prev.find((n) => n.id === targetId);
          if (!found) return prev;
          const updated: Note = {
            ...found,
            attachments: [...found.attachments, att],
            updated: now,
            updatedAt: now,
          };
          void saveNote(updated);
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

  // Recursive nested page tree renderer for the drawer sidebar
  const renderPageTree = (parentId: string | null, depth = 0): React.ReactNode => {
    if (depth > 4) return null;
    const children = getChildNotes(notes, parentId);
    return children.map((n) => (
      <div key={n.id}>
        <button
          className={`drawer-item${activeView === 'editor' && selectedNoteId === n.id ? ' active' : ''}`}
          style={{ paddingLeft: 10 + depth * 14 }}
          onClick={() => void handleOpenNoteById(n.id)}
        >
          <FileText size={14} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {n.title || 'Untitled'}
          </span>
        </button>
        {renderPageTree(n.id, depth + 1)}
      </div>
    ));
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
    void flushPendingSaves();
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
              void flushPendingSaves();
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

          <div className="drawer-section-title">Pages</div>
          {renderPageTree(null)}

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
            onClick={() => {
              void flushPendingSaves();
              setActiveView((v) => (v === 'graph' ? 'notes' : 'graph'));
            }}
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
            onSelectNote={(id) => void handleOpenNoteById(id)}
          />
        ) : activeView === 'editor' && selectedNote ? (
          <BlockEditor
            note={selectedNote}
            allNotes={notes}
            backlinks={selectedBacklinks}
            saveState={saveState}
            onChange={schedulePersistNote}
            onBack={() => {
              void flushPendingSaves();
              setActiveView('notes');
            }}
            onDelete={handleDeleteNote}
            onOpenNoteById={(id) => void handleOpenNoteById(id)}
            onOpenNoteByTitle={(title) => void handleOpenNoteByTitle(title)}
            onCreateSubPage={(parent) => void handleCreateSubPage(parent)}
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
                onOpenNote={(n) => void handleOpenNoteById(n.id)}
                onUpdateNote={schedulePersistNote}
              />
            ) : filteredNotes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--fg-muted)' }}>
                No matching notes found. Tap <strong>+</strong> to capture a new note.
              </div>
            ) : (
              <div className="notes-grid">
                {filteredNotes.map((note) => {
                  const effTags = getEffectiveTags(note);
                  return (
                    <button
                      key={note.id}
                      className="note-card"
                      onClick={() => void handleOpenNoteById(note.id)}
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
                        {effTags.slice(0, 3).map((t) => (
                          <span key={t} className="tag-chip">
                            #{t}
                          </span>
                        ))}
                        {note.attachments.length > 0 && (
                          <span style={{ marginLeft: 'auto' }}>{note.attachments.length} file(s)</span>
                        )}
                      </div>
                    </button>
                  );
                })}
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
