import { useEffect, useState } from 'react';
import { Logo } from './Logo';

/** Matte black custom splash screen — ~1 second fade-out into Home, never longer. */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 650);
    const doneTimer = window.setTimeout(() => onDone(), 1000);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onDone]);

  return (
    <div className={`splash-screen${fading ? ' fade-out' : ''}`} role="status" aria-label="Loading FahmNotes">
      <Logo size={84} />
      <div className="splash-title">FahmNotes</div>
      <div className="splash-sub">FahmWorld Ecosystem</div>
    </div>
  );
}
