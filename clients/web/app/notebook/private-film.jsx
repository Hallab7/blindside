'use client';
import { useEffect, useRef, useState } from 'react';

// Some media backends cannot open a cookie-authenticated streaming URL. For a
// bounded clip, let the browser fetch the same permitted bytes and play a Blob.
export default function PrivateFilm({ src, ref: forwarded, ...props }) {
  const [fallback, setFallback] = useState(null),
    [error, setError] = useState('');
  const active = useRef(null),
    mounted = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    const scope = { controller, attempted: false, url: null };
    active.current = scope;
    setFallback(null);
    setError('');
    if (mounted.current?.error) recover();
    return () => {
      controller.abort();
      if (scope.url) URL.revokeObjectURL(scope.url);
    };
  }, [src]);
  async function recover() {
    const scope = active.current;
    if (!scope || !src) return;
    if (scope.attempted) {
      setError('This browser could not play the permitted recording. Try another supported browser.');
      return;
    }
    scope.attempted = true;
    try {
      const response = await fetch(src, { signal: scope.controller.signal, credentials: 'same-origin' });
      const length = Number(response.headers.get('Content-Length'));
      if (!response.ok || !length || length > 32 * 1024 * 1024) {
        await response.body?.cancel();
        throw new Error();
      }
      const body = await response.blob();
      if (body.size !== length || scope.controller.signal.aborted) return;
      scope.url = URL.createObjectURL(body);
      setFallback({ src, url: scope.url });
    } catch {
      if (!scope.controller.signal.aborted)
        setError('Playback unavailable. Check access or prepare a smaller review copy.');
    }
  }
  function attach(node) {
    mounted.current = node;
    if (typeof forwarded === 'function') forwarded(node);
    else if (forwarded) forwarded.current = node;
  }
  return (
    <>
      <video
        {...props}
        ref={attach}
        src={fallback?.src === src ? fallback.url : src}
        onError={recover}
      />
      {error && <p role="status">{error}</p>}
    </>
  );
}
