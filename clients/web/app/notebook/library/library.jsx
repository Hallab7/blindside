'use client';
import { useState } from 'react';
import Link from 'next/link';
const blank = { search: '', period: '', role: '', pressure: '', status: '' };
export default function Library({ data }) {
  const [filters, setFilters] = useState(blank),
    [message, setMessage] = useState(''),
    [frames, setFrames] = useState(null),
    [selected, setSelected] = useState(null),
    [suggestions, setSuggestions] = useState([]);
  const films = data.films.filter((f) => {
    const marks = data.marks.filter((m) => m.sessionId === f.sessionId);
    const matching = marks.filter((m) =>
      ['period', 'role', 'pressure'].every((k) => !filters[k] || m[k] === filters[k]),
    );
    return (
      (!['period', 'role', 'pressure'].some((k) => filters[k]) || matching.length > 0) &&
      (!filters.status || (filters.status === 'has decisions') === !!f.decisions) &&
      [f.session, ...matching.map((m) => m.label)]
        .join(' ')
        .toLowerCase()
        .includes(filters.search.toLowerCase())
    );
  });
  async function change(path, input) {
    const response = await fetch('/v1/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error('Could not save this change. Recheck the source and try again.');
    return response.json();
  }
  async function act(fn) {
    try {
      setMessage('');
      await fn();
    } catch (e) {
      setMessage(e.message);
    }
  }
  async function inspect(f) {
    setSelected(f);
    setFrames(null);
    const r = await fetch('/v1/sources/' + f.sourceId + '/suggestions');
    if (!r.ok) throw new Error('Source unavailable.');
    setSuggestions(await r.json());
  }
  return (
    <div className="workspace-grid">
      <section className="stack">
        <h2>Find footage</h2>
        <label className="film-search">
          Search sessions and markers
          <input
            type="search"
            placeholder="Search your footage"
            value={filters.search}
            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
          />
        </label>
        <details className="library-filters">
          <summary>Filter recordings</summary>
          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get('name');
              act(async () => {
                await change('library', {
                  action: 'save filters',
                  id: crypto.randomUUID(),
                  name,
                  filters,
                });
                location.reload();
              });
            }}
          >
            {['period', 'role', 'pressure', 'status'].map((k) => (
              <label key={k}>
                {k[0].toUpperCase() + k.slice(1)}
                <select value={filters[k]} onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}>
                  <option value="">All</option>
                  {(k === 'status'
                    ? ['has decisions', 'no decisions']
                    : [...new Set(data.marks.map((m) => m[k]).filter(Boolean))]
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Saved search name
              <input name="name" required maxLength={100} />
            </label>
            <button>Save these filters</button>
          </form>
        </details>
        {data.views.map((v) => (
          <button key={v.id} onClick={() => setFilters({ ...blank, ...v.filters })}>
            {v.name}
          </button>
        ))}
        {data.films.length === 0 ? (
          <div className="empty-library">
            <h3>No recordings yet</h3>
            <p>Add footage to a session to find it here.</p>
            <Link href="/notebook">Open my sessions</Link>
          </div>
        ) : (
          <div className="row">
            <p role="status">
              {films.length} {films.length === 1 ? 'recording' : 'recordings'}
            </p>
            {Object.values(filters).some(Boolean) && (
              <button className="text-btn" onClick={() => setFilters(blank)}>
                Clear filters
              </button>
            )}
          </div>
        )}
        {films.map((f) => (
          <article className="card" key={f.sourceId}>
            <h3>
              <Link href={'/notebook/sessions/' + f.sessionId}>{f.session}</Link>
            </h3>
            <p>
              {f.origin} · {f.decisions} decisions
            </p>
            <button onClick={() => act(() => inspect(f))}>Inspect recording</button>
          </article>
        ))}
      </section>
      <section className="stack">
        {selected && (
          <article className="card stack">
            <h2>{selected.session}</h2>
            {selected.origin === 'owner' && (
              <button
                onClick={() =>
                  act(async () => {
                    const r = await fetch('/v1/sources/' + selected.sourceId + '/frames');
                    if (!r.ok) throw new Error('Preview unavailable.');
                    setFrames((await r.json()).frames);
                  })
                }
              >
                Sample six source frames
              </button>
            )}
            {frames?.map((f) => (
              <figure key={f.ms}>
                <img
                  src={'data:image/jpeg;base64,' + f.image}
                  alt={'Recording at ' + (f.ms / 1000).toFixed(1) + ' seconds'}
                  width="224"
                />
                <figcaption>{(f.ms / 1000).toFixed(1)} s</figcaption>
              </figure>
            ))}
            {suggestions.map((s) => (
              <form
                key={s.markId}
                onSubmit={(e) => {
                  e.preventDefault();
                  const d = new FormData(e.currentTarget),
                    rejected = e.nativeEvent.submitter?.value === 'dismiss';
                  act(async () => {
                    await change('sources/' + selected.sourceId + '/suggestions', {
                      id: crypto.randomUUID(),
                      markId: s.markId,
                      revision: s.revision,
                      startMs: Math.round(Number(d.get('start')) * 1000),
                      endMs: Math.round(Number(d.get('end')) * 1000),
                      rejected,
                    });
                    await inspect(selected);
                    setMessage('Moment updated.');
                  });
                }}
              >
                <h3>{s.label}</h3>
                <p>
                  {s.period} · period clock {s.offsetMs / 1000} s
                </p>
                {s.startMs === null && <p>Verify the recording clock and enter a source range.</p>}
                <label>
                  Run-up start in seconds
                  <input
                    name="start"
                    type="number"
                    step=".001"
                    min="0"
                    defaultValue={s.startMs === null ? '' : s.startMs / 1000}
                    required
                  />
                </label>
                <label>
                  Run-up end in seconds
                  <input
                    name="end"
                    type="number"
                    step=".001"
                    min="0"
                    defaultValue={s.endMs === null ? '' : s.endMs / 1000}
                    required
                  />
                </label>
                <button>Save range</button>
                <button value="dismiss">Dismiss moment</button>
              </form>
            ))}
          </article>
        )}
        <h2>Practice playlists</h2>
        {data.playlists.map((p) => (
          <article key={p.id}>
            <h3>{p.name}</h3>
            <ol>
              {p.lessons.map((id) => (
                <li key={id}>
                  <Link href={'/notebook/studio/' + id}>{data.lessons.find((l) => l.id === id)?.question}</Link>
                </li>
              ))}
            </ol>
          </article>
        ))}
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const d = new FormData(e.currentTarget);
            act(async () => {
              await change('library', {
                action: 'playlist',
                id: crypto.randomUUID(),
                name: d.get('name'),
                lessons: d.getAll('lesson'),
              });
              location.reload();
            });
          }}
        >
          <label>
            Playlist name
            <input name="name" maxLength={100} required />
          </label>
          {data.lessons.map((l) => (
            <label key={l.id}>
              <input name="lesson" value={l.id} type="checkbox" />
              {l.question} · v{l.version}
            </label>
          ))}
          <button>Save playlist</button>
        </form>
        <p role="status">{message}</p>
      </section>
    </div>
  );
}
