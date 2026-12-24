import { useSyncExternalStore } from 'react';

/** A minimal external store; enough to share state between React and Phaser. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    get: () => state,
    set(patch: Partial<T>) {
      state = { ...state, ...patch };
      listeners.forEach((l) => l());
    },
    subscribe,
    /** Selector must return a primitive or a stable reference. */
    use<S>(selector: (s: T) => S): S {
      return useSyncExternalStore(subscribe, () => selector(state));
    },
  };
}
