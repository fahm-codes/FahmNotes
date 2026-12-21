import { getEffectiveTags } from '../core/markdown';
import type { Note, TaskStatus } from '../core/types';

interface DatabaseViewProps {
  notes: Note[];
  onOpenNote: (note: Note) => void;
  onUpdateNote: (updated: Note) => void;
}

/** Notion-style local Database / Table view for tracking tasks and projects inside notebooks. */
export function DatabaseView({ notes, onOpenNote, onUpdateNote }: DatabaseViewProps) {
  if (notes.length === 0) {
    return (
      <div className="db-table-wrap" style={{ padding: 28, textAlign: 'center', color: 'var(--fg-muted)' }}>
        No entries in this view yet. Tap + to create one.
      </div>
    );
  }

  return (
    <div className="db-table-wrap">
      <table className="db-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Status</th>
            <th>Tag</th>
            <th>Due Date</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((note) => {
            const tags = getEffectiveTags(note);
            return (
              <tr key={note.id}>
                <td>
                  <button className="db-title-btn" onClick={() => onOpenNote(note)}>
                    {note.title || 'Untitled'}
                  </button>
                </td>
                <td>
                  <select
                    className="db-select"
                    value={note.status}
                    onChange={(e) => {
                      const now = new Date().toISOString();
                      onUpdateNote({
                        ...note,
                        status: e.target.value as TaskStatus,
                        updated: now,
                        updatedAt: now,
                      });
                    }}
                  >
                    <option value="Todo">Todo</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Done">Done</option>
                    <option value="Backlog">Backlog</option>
                  </select>
                </td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                    {tags.length > 0 ? (
                      tags.map((t) => (
                        <span key={t} className="tag-chip">
                          #{t}
                        </span>
                      ))
                    ) : (
                      <span style={{ color: 'var(--fg-muted)', fontSize: 12 }}>—</span>
                    )}
                  </div>
                </td>
                <td>
                  <input
                    className="db-date"
                    type="date"
                    value={note.dueDate}
                    onChange={(e) => {
                      const now = new Date().toISOString();
                      onUpdateNote({
                        ...note,
                        dueDate: e.target.value,
                        updated: now,
                        updatedAt: now,
                      });
                    }}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
