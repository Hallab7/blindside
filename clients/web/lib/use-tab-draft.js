'use client';
import { useEffect, useState } from 'react';

// Only the active, authenticated form knows its account and object key. A draft
// lasts for this tab, including reloads and trips to another notebook screen.
export function useTabDraft(key) {
  const [state, setState] = useState({ key: null, fields: {}, notice: '' });
  useEffect(() => {
    let fields = {},
      notice = '';
    if (key)
      try {
        const raw = sessionStorage.getItem(key);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
            fields = saved;
            notice = 'Draft restored in this tab.';
          }
        }
      } catch {
        notice = 'Draft storage is unavailable. Keep this tab open until you save.';
      }
    setState({ key, fields, notice });
  }, [key]);
  const ready = state.key === key;
  const fields = ready ? state.fields : {};
  function update(name, value) {
    const next = { ...fields, [name]: value };
    let notice = '';
    if (key)
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
        notice = 'Draft saved in this tab.';
      } catch {
        notice = 'Draft storage is unavailable. Keep this tab open until you save.';
      }
    setState({ key, fields: next, notice });
  }
  function clear() {
    if (key)
      try {
        sessionStorage.removeItem(key);
      } catch {}
    setState({ key, fields: {}, notice: '' });
  }
  return { ready, fields, update, clear, notice: ready ? state.notice : '' };
}
