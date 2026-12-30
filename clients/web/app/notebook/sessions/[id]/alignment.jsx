'use client';
import { useRef, useState, useEffect } from 'react';

const micros = (seconds) => Math.round(Number(seconds) * 1e6);
export default function Alignment({ session, periods, history }) {
  const [a, setA] = useState(session.sources[0]?.id),
    [b, setB] = useState(session.sources[1]?.id);
  const [period, setPeriod] = useState(periods[0]?.id || ''),
    [clock, setClock] = useState('0');
  const [anchors, setAnchors] = useState([]),
    [check, setCheck] = useState(null),
    [gaps, setGaps] = useState([]);
  const [mapping, setMapping] = useState(null),
    [message, setMessage] = useState('');
  const [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1);
  const [versions, setVersions] = useState(history);
  const left = useRef(null),
    right = useRef(null);
  const root = '/v1/sessions/' + session.id;
  function reset() {
    setAnchors([]);
    setCheck(null);
    setGaps([]);
    setMapping(null);
    setPlaying(false);
  }
  function capture() {
    return {
      periodUs: micros(clock),
      aUs: micros(left.current.currentTime),
      bUs: micros(right.current.currentTime),
    };
  }
  function local(map, t) {
    return (map.sourceUs + ((t - map.periodUs) * map.numerator) / map.denominator) / 1e6;
  }
  async function save(event) {
    event.preventDefault();
    const d = new FormData(event.currentTarget);
    if (!check || !anchors.length || a === b || !period) {
      setMessage('Choose two recordings, a period, anchors and an independent check.');
      return;
    }
    const track = (id, key, video) => ({
      id,
      anchors: anchors.map((p) => ({ periodUs: p.periodUs, sourceUs: p[key] })),
      durationUs: micros(video.duration),
      gaps: gaps.filter((g) => g.id === id).map((g) => [g.start, g.end]),
    });
    const input = {
      id: crypto.randomUUID(),
      periodId: period,
      a: track(a, 'aUs', left.current),
      b: track(b, 'bUs', right.current),
      startUs: micros(d.get('start')),
      freezeUs: micros(d.get('freeze')),
      endUs: micros(d.get('end')),
      check: { ...check, clear: d.has('clear') },
    };
    try {
      const response = await fetch(root + '/alignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      setMapping({ command: input, result });
      setVersions((items) => [
        { id: result.id, revision: result.revision, command: input, result },
        ...items,
      ]);
      setMessage(
        result.verified
          ? 'Independent visual check passed.'
          : 'Single-angle review only · ' + result.reason,
      );
    } catch {
      setMessage('Could not save this alignment. Check the clock values and both source recordings.');
    }
  }
  useEffect(() => {
    if (!playing || !mapping?.result.verified) return;
    const l = left.current,
      r = right.current,
      { command, result } = mapping;
    let skewSince = 0,
      cancelled = false;
    const pauseBoth = () => {
      l.pause();
      r.pause();
      setPlaying(false);
    };
    async function play() {
      l.playbackRate = (speed * result.left.numerator) / result.left.denominator;
      r.playbackRate = (speed * result.right.numerator) / result.right.denominator;
      l.currentTime = local(result.left, command.startUs);
      r.currentTime = local(result.right, command.startUs);
      try {
        await Promise.all([l.play(), r.play()]);
      } catch {
        if (!cancelled) pauseBoth();
      }
    }
    play();
    const timer = setInterval(() => {
      const periodTime =
        ((l.currentTime * 1e6 - result.left.sourceUs) * result.left.denominator) /
          result.left.numerator +
        result.left.periodUs;
      if (periodTime >= command.endUs) {
        l.currentTime = local(result.left, command.startUs);
        r.currentTime = local(result.right, command.startUs);
        return;
      }
      const skew = r.currentTime - local(result.right, periodTime);
      if (Math.abs(skew) <= 0.08) {
        skewSince = 0;
        return;
      }
      if (!skewSince) skewSince = performance.now();
      if (performance.now() - skewSince > 2000) {
        pauseBoth();
        setMessage('Comparison paused because playback could not stay aligned.');
        return;
      }
      if (!r.seeking) r.currentTime = local(result.right, periodTime);
    }, 100);
    return () => {
      cancelled = true;
      clearInterval(timer);
      l.pause();
      r.pause();
    };
  }, [playing, mapping, speed]);
  if (session.sources.length < 2) return null;
  const options = session.sources.map((s, i) => (
    <option key={s.id} value={s.id}>
      Recording {i + 1}
    </option>
  ));
  return (
    <details>
      <summary>Align two camera angles</summary>
      <div className="card stack">
        <label>
          Match period
          <select
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
              reset();
            }}
          >
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="workspace-grid">
          {[
            [a, setA, left, 'A'],
            [b, setB, right, 'B'],
          ].map(([id, set, ref, label]) => (
            <div key={label}>
              <label>
                Angle {label}
                <select
                  value={id}
                  onChange={(e) => {
                    set(e.target.value);
                    reset();
                  }}
                >
                  {options}
                </select>
              </label>
              <video ref={ref} controls playsInline preload="metadata" src={'/v1/sources/' + id} />
            </div>
          ))}
        </div>
        <button
          onClick={async () => {
            if (!confirm('Analyze sound from these two owned recordings to propose an offset?')) return;
            try {
              const response = await fetch(root + '/audio-proposal', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ a, b, allowSound: true }),
              });
              if (!response.ok) throw new Error();
              const data = await response.json();
              setMessage(
                data.proposal
                  ? 'Proposed offset ' + data.proposal.offsetUs / 1e6 + ' s. Check a visible event.'
                  : 'Sound could not distinguish an offset. Use visual anchors.',
              );
            } catch {
              setMessage('Sound analysis is unavailable for this pair.');
            }
          }}
        >
          Propose offset from permitted sound
        </button>
        <label>
          Period position (seconds)
          <input
            type="number"
            min="0"
            step=".001"
            value={clock}
            onChange={(e) => setClock(e.target.value)}
          />
        </label>
        <div className="row">
          <button disabled={anchors.length >= 2} onClick={() => setAnchors([...anchors, capture()])}>
            Set anchor {Math.min(2, anchors.length + 1)}
          </button>
          <button onClick={() => setAnchors(anchors.slice(0, -1))} disabled={!anchors.length}>
            Undo anchor
          </button>
          <button onClick={() => setCheck(capture())}>Capture independent check</button>
        </div>
        <p>
          {anchors.length} anchors · {check ? 'Independent check recorded' : 'Independent check needed'}
        </p>
        <details>
          <summary>Exclude a gap</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              setGaps([
                ...gaps,
                { id: d.get('track'), start: micros(d.get('from')), end: micros(d.get('to')) },
              ]);
            }}
          >
            <label>
              Gap source<select name="track">{options}</select>
            </label>
            <label>
              From seconds
              <input name="from" type="number" step=".001" required />
            </label>
            <label>
              To seconds
              <input name="to" type="number" step=".001" required />
            </label>
            <button>Add gap</button>
          </form>
        </details>
        <form onSubmit={save}>
          {['start', 'freeze', 'end'].map((key) => (
            <label key={key}>
              Decision {key} (seconds)
              <input name={key} type="number" min="0" step=".001" required />
            </label>
          ))}
          <label>
            <input type="checkbox" name="clear" /> The independent event is clearly visible in both
            angles.
          </label>
          <button>Save alignment revision</button>
        </form>
        {versions.length > 0 && (
          <label>
            Saved revision
            <select
              value={mapping?.result.id ?? ''}
              onChange={(e) => {
                const v = versions.find((item) => item.id === e.target.value);
                if (!v) return;
                setA(v.command.a.id);
                setB(v.command.b.id);
                setPeriod(v.command.periodId);
                setMapping(v);
                setPlaying(false);
                setMessage(
                  v.result.verified
                    ? 'Verified revision'
                    : 'Single-angle review only · ' + v.result.reason,
                );
              }}
            >
              <option value="">Choose a revision</option>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  Revision {v.revision} · {v.result.verified ? 'verified' : v.result.reason}
                </option>
              ))}
            </select>
          </label>
        )}
        {mapping?.result.verified && (
          <>
            <label>
              Playback rate
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <button onClick={() => setPlaying(!playing)}>
              {playing ? 'Pause comparison' : 'Loop verified interval'}
            </button>
          </>
        )}
        <p role="status">{message}</p>
      </div>
    </details>
  );
}
