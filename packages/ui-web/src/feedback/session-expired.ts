'use client';

import { useSyncExternalStore } from 'react';

/**
 * Tiny module-level channel between the API client layer (not React) and the session-expired
 * dialog (React). The app's `createApiClient` call emits on 401s; a single guard component
 * near the root subscribes and opens the dialog.
 */
type Listener = () => void;

let expired = false;
const listeners = new Set<Listener>();

export const sessionExpiry = {
  emit() {
    expired = true;
    for (const listener of listeners) listener();
  },
  reset() {
    expired = false;
    for (const listener of listeners) listener();
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  snapshot() {
    return expired;
  },
};

/** True once any API call has reported an expired session until `reset()` runs. */
export function useSessionExpired(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const unsubscribe = sessionExpiry.subscribe(listener);
      return () => {
        unsubscribe();
      };
    },
    () => sessionExpiry.snapshot(),
    () => false,
  );
}
