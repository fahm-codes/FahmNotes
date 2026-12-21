import { useState } from 'react';
import { CheckSquare, FilePlus2, ImagePlus, Mic, Plus } from 'lucide-react';

interface QuickCaptureProps {
  onNewNote: () => void;
  onNewChecklist: () => void;
  onVoiceNote: () => void;
  onAttachImage: () => void;
}

/** Evernote-style quick-capture "+" FAB on Home. */
export function QuickCapture({
  onNewNote,
  onNewChecklist,
  onVoiceNote,
  onAttachImage,
}: QuickCaptureProps) {
  const [open, setOpen] = useState(false);

  const run = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div className="fab-wrap">
      {open && (
        <div className="fab-menu" role="menu" aria-label="Quick capture options">
          <button className="fab-option" onClick={() => run(onAttachImage)}>
            <ImagePlus size={16} /> Attach Image
          </button>
          <button className="fab-option" onClick={() => run(onVoiceNote)}>
            <Mic size={16} /> Voice Note
          </button>
          <button className="fab-option" onClick={() => run(onNewChecklist)}>
            <CheckSquare size={16} /> Checklist
          </button>
          <button className="fab-option" onClick={() => run(onNewNote)}>
            <FilePlus2 size={16} /> New Note
          </button>
        </div>
      )}
      <button
        className={`fab-main${open ? ' open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label="Quick capture"
        title="Quick capture"
      >
        <Plus size={26} color="#0b0b0d" stroke="#0b0b0d" />
      </button>
    </div>
  );
}
