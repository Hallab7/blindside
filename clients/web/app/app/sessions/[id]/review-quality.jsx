'use client';
import { useEffect, useState } from 'react';

export default function ReviewQuality({ source, onFrames }) {
  const [job, setJob] = useState(null);
  const [quality, setQuality] = useState('360.mp4');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!job || !['queued', 'running'].includes(job.state)) return;
    let active = true;
    const timer = setInterval(async () => {
      try {
        const response = await fetch('/v1/review-jobs/' + job.id);
        if (!response.ok) throw new Error();
        const next = await response.json();
        if (active) setJob(next);
      } catch {
        if (active) {
          setJob(null);
          setError('Review media is unavailable.');
        }
      }
    }, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [job?.id, job?.state]);
  useEffect(() => {
    if (job?.state !== 'ready') return;
    let active = true;
    (async () => {
      const r = await fetch('/v1/review-jobs/' + job.id + '/frames.txt');
      if (!r.ok) return;
      const [n, d] = job.timeBase.split('/').map(Number);
      const frames = (await r.text())
        .trim()
        .split(/\s+/)
        .map((v) => (Number(v) * n) / d);
      if (active && frames.length && frames.every(Number.isFinite))
        onFrames(frames.map((t) => t - frames[0]));
    })().catch(() => {});
    return () => {
      active = false;
    };
  }, [job?.state, job?.id, onFrames]);
  async function prepare() {
    setError('');
    try {
      const response = await fetch('/v1/review-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceId: source }),
      });
      if (!response.ok) throw new Error();
      const receipt = await response.json();
      const status = await fetch('/v1/review-jobs/' + receipt.id);
      if (!status.ok) throw new Error();
      setJob(await status.json());
    } catch {
      setError('Could not prepare review media.');
    }
  }
  return (
    <details>
      <summary>Review quality and source frames</summary>
      {(!job || job.state === 'failed') && <button onClick={prepare}>Prepare review copies</button>}
      {job && <p role="status">Review copies · {job.state}</p>}
      {job?.state === 'ready' && (
        <>
          <label>
            Preview resolution
            <select value={quality} onChange={(e) => setQuality(e.target.value)}>
              <option value="360.mp4">360p</option>
              <option value="720.mp4">720p</option>
            </select>
          </label>
          <video controls src={'/v1/review-jobs/' + job.id + '/' + quality} />
          <p>
            {job.frameCount} source frames · time base {job.timeBase}
          </p>
          <a download="frame-timestamps.txt" href={'/v1/review-jobs/' + job.id + '/frames.txt'}>
            Download original frame timestamps
          </a>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
