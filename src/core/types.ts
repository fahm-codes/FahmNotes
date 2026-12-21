export type ThemeMode = 'dark' | 'light';

export type TaskStatus = 'Todo' | 'In Progress' | 'Done' | 'Backlog';

export interface NoteAttachment {
  id: string;
  name: string;
  kind: 'image' | 'audio';
  mimeType: string;
  path: string; // private path relative to vault attachments root
  created: string;
}

export interface Note {
  id: string;
  title: string;
  notebook: string;
  tags: string[];
  body: string;
  created: string;
  updated: string;
  pinned: boolean;
  status: TaskStatus;
  dueDate: string;
  attachments: NoteAttachment[];
}

export interface SlashCommandItem {
  id: string;
  trigger: string;
  label: string;
  description: string;
  snippet: string;
  cursorOffset?: number;
}

export interface GraphNode {
  id: string;
  title: string;
  notebook: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
  pinned: boolean;
}

export interface GraphEdge {
  source: string;
  target: string;
}

export interface UpdateInfo {
  available: boolean;
  latestVersion: string;
  currentVersion: string;
  releaseNotes: string;
  apkUrl: string | null;
  apkName: string | null;
  publishedAt: string | null;
}

export interface AppSettings {
  theme: ThemeMode;
  repo: string; // e.g. "fahm-codes/FahmNotes"
  autoCheckUpdates: boolean;
  shakeToReport: boolean;
  githubToken: string;
}

export const APP_VERSION = '1.0.0';
export const DEFAULT_REPO = 'fahm-codes/FahmNotes';
export const BUILDER_HANDLE = 'fahm-codes';
export const BUILDER_NAME = 'Md Fahmid Hasan Sunny';
