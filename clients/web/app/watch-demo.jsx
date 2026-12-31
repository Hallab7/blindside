'use client';

import { useRef, useState } from 'react';
import { Play, X } from 'lucide-react';

const film = '/demo/blindside-match-notebook.mp4';
export default function WatchDemo() {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);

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
        onClose={() => setOpen(false)}>
        <div className="demo-content">
          <div className="demo-heading">
            <h2 id="demo-title">Blindside in action</h2>
            <button type="button" className="icon-btn" aria-label="Close demo" onClick={close}><X /></button>
          </div>
          {open && <video controls playsInline autoPlay src={film} aria-label="Blindside product demo">
            <track kind="captions" src="/demo/blindside-en.vtt" srcLang="en" label="English" />
          </video>}
        </div>
      </dialog>
    </>
  );
}
