'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';

export default function DemoModal({ returnToPrevious = false }) {
  const dialog = useRef(null);
  const video = useRef(null);
  const router = useRouter();

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);

  function dismiss() {
    video.current?.pause();
    if (returnToPrevious) router.back();
    else router.replace('/', { scroll: false });
  }

  return (
    <dialog
      className="demo-dialog"
      ref={dialog}
      aria-labelledby="demo-title"
      onCancel={event => { event.preventDefault(); dismiss(); }}
      onClick={event => { if (event.target === dialog.current) dismiss(); }}
    >
      <div className="demo-content">
        <div className="demo-heading">
          <h2 id="demo-title">Blindside in action</h2>
          <button type="button" className="icon-btn" aria-label="Close demo" onClick={dismiss}>
            <X aria-hidden="true" />
          </button>
        </div>
        <video ref={video} controls autoPlay playsInline preload="metadata" aria-label="Blindside product demo"
          poster="/demo/match-notebook-poster.jpg" src="/demo/blindside-match-notebook.mp4">
          <track kind="captions" src="/demo/blindside-en.vtt" srcLang="en" label="English" />
        </video>
      </div>
    </dialog>
  );
}
