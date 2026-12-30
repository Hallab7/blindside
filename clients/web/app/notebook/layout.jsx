'use client';
import { useEffect } from 'react';

export default function PrivateLayout({ children }) {
  useEffect(() => {
    const changed = event => {
      if (event.key === 'blindside.identity-change') window.location.reload();
    };
    const returned = event => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', returned);
    return () => {
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', returned);
    };
  }, []);
  return children;
}
