'use client';
import { useEffect, useState } from 'react';

export default function ReviewQuality({ source, smallClip, onFrames }) {
  const [job, setJob] = useState(null);
  const [quality, setQuality] = useState('360.mp4');
  const [request, setRequest] = useState(smallClip ? 1 : 0);
  const [error, setError] = useState('');
  const [indexed, setIndexed] = useState(false);
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    let timer;
    let loadedVersion;
    async function read(path, options = {}) {
      const response = await fetch(path, { ...options, signal: controller.signal });
      if (!response.ok) throw new Error();
      return response;
    }
    function failed() {
      if (!controller.signal.aborted)
        setError('Frame stepping is unavailable. You can still pause and mark the recording.');
    }
    async function poll(id) {
      const next = await (await read('/v1/review-jobs/' + id)).json();
      if (controller.signal.aborted) return;
      setJob(next);
      if (['ready', 'running'].includes(next.state) && next.version && next.version !== loadedVersion) {
        const raw = await (await read('/v1/review-jobs/' + id + '/frames.txt')).text();
        const [n, d] = next.timeBase.split('/').map(Number);
        const pts = raw.trim().split(/\s+/).map(Number);
        if (!raw.trim() || !(n > 0 && d > 0) || !pts.every(Number.isSafeInteger)) throw new Error();
        const times = [...new Set(pts.map((p) => ((p - pts[0]) * n) / d))];
        if (times.some((t, i) => !Number.isFinite(t) || (i > 0 && t <= times[i - 1]))) throw new Error();
        if (!controller.signal.aborted) {
          onFrames(times);
          setIndexed(true);
          loadedVersion = next.version;
        }
      }
      if (['queued', 'running'].includes(next.state) && !controller.signal.aborted) {
        timer = setTimeout(() => poll(id).catch(failed), 1500);
      } else if (next.state !== 'ready') failed();
    }
    async function prepare() {
      setError('');
      const receipt = await (
        await read('/v1/review-jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourceId: source }),
        })
      ).json();
      await poll(receipt.id);
    }
    prepare().catch(failed);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [source, request, onFrames]);
  return (
    <>
      {indexed && (
        <p className="meta" role="status">
          Source frames ready. Use Previous frame and Next frame to choose the moment.
        </p>
      )}
      {!indexed && (
        <div className="frame-status">
          <span role="status">
            {error ||
              (request ? 'Preparing source frames…' : 'Prepare the source frame index for precise stepping.')}
          </span>
          {(!request || error) && (
            <button type="button" onClick={() => setRequest((r) => r + 1)}>
              {error ? 'Retry frame index' : 'Prepare source frames'}
            </button>
          )}
        </div>
      )}
      <details>
        <summary>Review quality and source frames</summary>
        {job?.state === 'ready' && (
          <>
            <label>
              Preview resolution
              <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                <option value="360.mp4">360p</option>
                <option value="720.mp4">720p</option>
              </select>
            </label>
            <video controls preload="none" src={'/v1/review-jobs/' + job.id + '/' + quality} />
            <p>
              {job.frameCount} source frames · time base {job.timeBase}
            </p>
            <a download="frame-timestamps.txt" href={'/v1/review-jobs/' + job.id + '/frames.txt'}>
              Download original frame timestamps
            </a>
          </>
        )}
        {job?.state !== 'ready' && (
          <p>Preview resolutions become available when the recording has been prepared.</p>
        )}
      </details>
    </>
  );
}
