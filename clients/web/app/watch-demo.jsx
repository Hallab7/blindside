'use client';

import { useRef, useState } from 'react';
import { ExternalLink, Play, X } from 'lucide-react';

const film = '/demo/blindside-match-notebook.mp4';
const chapters = [
  [0, 'Read the play'],
  [27, 'Bring your film'],
  [48, 'Commit a choice'],
  [59, 'Watch the strike'],
  [76, 'Reflect'],
  [93, 'Take it to training'],
  [105, 'Return to practice'],
];

export default function WatchDemo() {
  const dialog = useRef(null);
  const player = useRef(null);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [chapter, setChapter] = useState(0);

  function close() {
    dialog.current.close();
  }

  return (
    <>
      <button className="watch-demo" type="button" aria-haspopup="dialog" onClick={() => {
        dialog.current.showModal();
        setOpen(true);
      }}>
        <Play size={16} fill="currentColor" aria-hidden="true" /> Watch demo
      </button>
      <dialog className="demo-dialog" ref={dialog} aria-labelledby="demo-title"
        onClick={event => { if (event.target === dialog.current) close(); }}
        onClose={() => { setOpen(false); setReady(false); setChapter(0); }}>
        <div className="demo-content">
          <div className="demo-heading">
            <h2 id="demo-title">Blindside in action</h2>
            <button type="button" className="icon-btn" aria-label="Close demo" onClick={close}><X /></button>
          </div>
          {open && <video ref={player} controls playsInline autoPlay src={film} aria-label="Blindside product demo"
            onLoadedMetadata={() => setReady(true)}
            onTimeUpdate={event => setChapter(chapters.findLastIndex(([start]) => start <= event.currentTarget.currentTime))}>
            <track kind="captions" src="/demo/blindside-en.vtt" srcLang="en" label="English" />
          </video>}
          <div className="demo-chapters" role="group" aria-label="Demo chapters">
            {chapters.map(([start, title], index) => (
              <button key={start} type="button" disabled={!ready} aria-current={chapter === index ? 'true' : undefined}
                onClick={() => { player.current.currentTime = start; player.current.play().catch(() => {}); }}>
                <span>{Math.floor(start / 60)}:{String(start % 60).padStart(2, '0')}</span> {title}
              </button>
            ))}
          </div>
          <a className="demo-direct" href={film} target="_blank" rel="noreferrer">Open video directly <ExternalLink size={14} /></a>
        </div>
      </dialog>
    </>
  );
}
