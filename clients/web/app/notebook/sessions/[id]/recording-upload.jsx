'use client';
import { useEffect, useRef, useState } from 'react';
import { uploadOriginal } from '../../../../lib/uploads';

const quickLimit = (process.env.NEXT_PUBLIC_HOSTED_UPLOADS === '1' ? 4 : 32) * 1024 * 1024;
function fileSize(bytes) {
  return bytes >= 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1) + ' MiB' : Math.ceil(bytes / 1024) + ' KiB';
}

export default function RecordingUpload({ sessionId, owner, full = false }) {
  const [file, setFile] = useState(null);
  const [grant, setGrant] = useState(false);
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState(false);
  const request = useRef(null),
    operation = useRef(null);
  useEffect(() => {
    setReady(true);
    return () => request.current?.abort();
  }, []);
  const importing =
    full || (file && (file.size > quickLimit || !['video/mp4', 'video/webm'].includes(file.type)));
  async function submit(event) {
    event.preventDefault();
    if (!file || !grant || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setProgress(0);
    setNotice('');
    try {
      let sourceId;
      if (importing) {
        sourceId = await uploadOriginal({
          file,
          owner,
          sessionId,
          signal: controller.signal,
          onProgress: (done, total) => setProgress(done / total),
        });
      } else {
        const response = await fetch('/v1/sessions/' + sessionId + '/sources', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': file.type,
            'X-Expected-Account': owner,
            'Idempotency-Key': operation.current,
            'X-Footage-Grant': 'private-owner',
          },
          body: file,
        });
        if (!response.ok)
          throw new Error(
            response.status === 415
              ? 'Choose a readable MP4 or WebM.'
              : 'The clip could not be added. Check the connection and retry.',
          );
        sourceId = (await response.json()).id;
      }
      location.assign('/notebook/sessions/' + sessionId + '?source=' + sourceId + '#decision-point');
    } catch (error) {
      setNotice(
        controller.signal.aborted ? 'Upload paused. Resume with the same original recording.' : error.message,
      );
      setProgress(null);
      request.current = null;
    }
  }
  const active = progress !== null;
  return (
    <form onSubmit={submit} className={full ? 'card stack' : 'stack'}>
      <label>
        {full ? 'Full recording' : 'Video file'}
        <input
          name="movie"
          type="file"
          accept="video/*,.mov,.webm"
          required
          disabled={!ready || active}
          onChange={(e) => {
            setFile(e.target.files[0] || null);
            setGrant(false);
            setNotice('');
            operation.current = crypto.randomUUID();
          }}
        />
      </label>
      {file && (
        <div className="upload-selection">
          <strong>{file.name}</strong>
          <span>{fileSize(file.size)}</span>
        </div>
      )}
      <p className="meta">
        {importing
          ? 'Full recordings upload in parts. You can pause here or select the same original later to resume.'
          : 'MP4 and WebM clips up to 32 MiB use quick upload. Larger recordings use the resumable importer.'}
      </p>
      <label className="check">
        <input
          type="checkbox"
          checked={grant}
          onChange={(e) => setGrant(e.target.checked)}
          required
          disabled={active}
        />
        {full
          ? 'I have permission to store and review this recording privately.'
          : 'I have permission to store and review this footage privately.'}
      </label>
      <button className="primary" disabled={!ready || active || !file?.size || !grant}>
        {active
          ? 'Uploading…'
          : full
            ? 'Upload or resume'
            : importing
              ? 'Import full recording'
              : 'Add private clip'}
      </button>
      {active && (
        <div className="upload-feedback" role="status">
          {importing ? (
            <>
              <progress value={progress} max="1" aria-label="Upload progress" />
              <span>
                {progress === 1
                  ? 'Checking the uploaded recording…'
                  : Math.round(progress * 100) + '% uploaded'}
              </span>
            </>
          ) : (
            'Uploading clip…'
          )}
        </div>
      )}
      {active && importing && progress < 1 && (
        <button type="button" onClick={() => request.current?.abort()}>
          Pause upload
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}
