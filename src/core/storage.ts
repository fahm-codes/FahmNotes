import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import JSZip from 'jszip';
import { parseNoteMarkdown, serializeNoteMarkdown, slugify } from './markdown.ts';
import { createSeedNotes } from './seed.ts';
import type { AppSettings, Note, NoteAttachment } from './types.ts';
import { DEFAULT_REPO } from './types.ts';

const VAULT_DIR = 'vault';
const ATTACHMENTS_DIR = 'attachments';
const SETTINGS_KEY = 'fahmnotes_settings_v1';
const WEB_NOTES_PREFIX = 'fahmnotes_vault_md_v1:';
const WEB_ATT_DB = 'fahmnotes_attachments_v1';
const WEB_ATT_STORE = 'files';

const isNative = () => Capacitor.isNativePlatform();

// ---------- IndexedDB helper for web preview private attachment storage ----------
function openAttDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(WEB_ATT_DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(WEB_ATT_STORE)) {
        req.result.createObjectStore(WEB_ATT_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(key: string, value: Blob): Promise<void> {
  const db = await openAttDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_ATT_STORE, 'readwrite');
    tx.objectStore(WEB_ATT_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key: string): Promise<Blob | undefined> {
  const db = await openAttDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_ATT_STORE, 'readonly');
    const req = tx.objectStore(WEB_ATT_STORE).get(key);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openAttDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(WEB_ATT_STORE, 'readwrite');
    tx.objectStore(WEB_ATT_STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Base64 helpers ----------
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const idx = res.indexOf(',');
      resolve(idx >= 0 ? res.slice(idx + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

// ---------- Ensure native directories exist ----------
async function ensureNativeDir(path: string): Promise<void> {
  try {
    await Filesystem.mkdir({ path, directory: Directory.Data, recursive: true });
  } catch {
    // already exists
  }
}

// ---------- Public Settings API ----------
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        repo: parsed.repo || DEFAULT_REPO,
        autoCheckUpdates: parsed.autoCheckUpdates ?? true,
        shakeToReport: parsed.shakeToReport ?? true,
        githubToken: parsed.githubToken || '',
      };
    }
  } catch {
    // ignore corrupt settings
  }
  return {
    theme: 'dark',
    repo: DEFAULT_REPO,
    autoCheckUpdates: true,
    shakeToReport: true,
    githubToken: '',
  };
}

export function saveSettings(settings: AppSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

// ---------- Public Vault Notes API ----------
export async function loadAllNotes(): Promise<Note[]> {
  let notes: Note[] = [];

  if (isNative()) {
    await ensureNativeDir(VAULT_DIR);
    try {
      const listing = await Filesystem.readdir({ path: VAULT_DIR, directory: Directory.Data });
      const mdFiles = listing.files.filter((f) => f.name.endsWith('.md'));
      for (const file of mdFiles) {
        try {
          const read = await Filesystem.readFile({
            path: `${VAULT_DIR}/${file.name}`,
            directory: Directory.Data,
            encoding: Encoding.UTF8,
          });
          const fallbackId = file.name.replace(/\.md$/, '');
          notes.push(parseNoteMarkdown(String(read.data), fallbackId));
        } catch {
          // skip unreadable file
        }
      }
    } catch {
      notes = [];
    }
  } else {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(WEB_NOTES_PREFIX)) {
        const md = localStorage.getItem(key) || '';
        const fallbackId = key.slice(WEB_NOTES_PREFIX.length);
        notes.push(parseNoteMarkdown(md, fallbackId));
      }
    }
  }

  // First launch seed
  if (notes.length === 0) {
    const seeded = createSeedNotes();
    for (const n of seeded) {
      await saveNote(n);
    }
    return seeded;
  }

  return notes.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updated.localeCompare(a.updated);
  });
}

export async function saveNote(note: Note): Promise<void> {
  const md = serializeNoteMarkdown(note);
  if (isNative()) {
    await ensureNativeDir(VAULT_DIR);
    await Filesystem.writeFile({
      path: `${VAULT_DIR}/${note.id}.md`,
      data: md,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
  } else {
    localStorage.setItem(`${WEB_NOTES_PREFIX}${note.id}`, md);
  }
}

/** Permanently delete note markdown AND all its associated private attachment files. */
export async function deleteNoteAndFiles(note: Note): Promise<void> {
  for (const att of note.attachments) {
    await deleteAttachmentFile(att.path);
  }

  if (isNative()) {
    try {
      await Filesystem.deleteFile({
        path: `${VAULT_DIR}/${note.id}.md`,
        directory: Directory.Data,
      });
    } catch {
      // ignore missing file
    }
    try {
      await Filesystem.rmdir({
        path: `${ATTACHMENTS_DIR}/${note.id}`,
        directory: Directory.Data,
        recursive: true,
      });
    } catch {
      // ignore missing dir
    }
  } else {
    localStorage.removeItem(`${WEB_NOTES_PREFIX}${note.id}`);
  }
}

// ---------- Private Attachments API (Images & Voice Notes) ----------
export async function saveAttachmentFile(
  noteId: string,
  blob: Blob,
  name: string,
  kind: 'image' | 'audio'
): Promise<NoteAttachment> {
  const attId = `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const extMatch = name.match(/\.[a-zA-Z0-9]{2,5}$/);
  const ext = extMatch ? extMatch[0].toLowerCase() : kind === 'audio' ? '.webm' : '.png';
  const safeName = `${slugify(name.replace(/\.[^.]+$/, '')).slice(0, 24)}-${attId}${ext}`;
  const relPath = `${ATTACHMENTS_DIR}/${noteId}/${safeName}`;
  const mimeType = blob.type || (kind === 'audio' ? 'audio/webm' : 'image/png');

  if (isNative()) {
    await ensureNativeDir(`${ATTACHMENTS_DIR}/${noteId}`);
    const base64 = await blobToBase64(blob);
    await Filesystem.writeFile({
      path: relPath,
      data: base64,
      directory: Directory.Data,
    });
  } else {
    await idbPut(relPath, blob);
  }

  return {
    id: attId,
    name: name || safeName,
    kind,
    mimeType,
    path: relPath,
    created: new Date().toISOString(),
  };
}

export async function loadAttachmentUrl(att: NoteAttachment): Promise<string | null> {
  try {
    if (isNative()) {
      const read = await Filesystem.readFile({
        path: att.path,
        directory: Directory.Data,
      });
      const dataStr = String(read.data);
      const blob = base64ToBlob(dataStr, att.mimeType);
      return URL.createObjectURL(blob);
    } else {
      const blob = await idbGet(att.path);
      return blob ? URL.createObjectURL(blob) : null;
    }
  } catch {
    return null;
  }
}

export async function deleteAttachmentFile(relPath: string): Promise<void> {
  try {
    if (isNative()) {
      await Filesystem.deleteFile({ path: relPath, directory: Directory.Data });
    } else {
      await idbDelete(relPath);
    }
  } catch {
    // ignore missing file
  }
}

// ---------- Export Vault (.zip) Backup ----------
export async function exportVaultZip(notes: Note[]): Promise<{ filename: string; count: number; sizeBytes: number }> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const note of notes) {
    const folder = slugify(note.notebook || 'inbox');
    let baseName = slugify(note.title || note.id);
    let candidate = `${folder}/${baseName}.md`;
    let i = 2;
    while (usedNames.has(candidate)) {
      candidate = `${folder}/${baseName}-${i}.md`;
      i++;
    }
    usedNames.add(candidate);
    zip.file(candidate, serializeNoteMarkdown(note));

    for (const att of note.attachments) {
      try {
        if (isNative()) {
          const read = await Filesystem.readFile({ path: att.path, directory: Directory.Data });
          zip.file(att.path, String(read.data), { base64: true });
        } else {
          const blob = await idbGet(att.path);
          if (blob) zip.file(att.path, blob);
        }
      } catch {
        // skip missing attachment during export
      }
    }
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `FahmNotes-Vault-${dateStr}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { filename, count: notes.length, sizeBytes: blob.size };
}
