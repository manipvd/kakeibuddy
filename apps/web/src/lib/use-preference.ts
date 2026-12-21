'use client';

import { useSyncExternalStore } from 'react';

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('portal-preference', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('portal-preference', callback);
  };
}

export function usePreference(key: string, fallback = '') {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  const save = (next: string) => {
    try {
      localStorage.setItem(key, next);
      window.dispatchEvent(new Event('portal-preference'));
      return true;
    } catch {
      return false;
    }
  };
  return [value, save] as const;
}
