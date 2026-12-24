import { useSyncExternalStore } from "react";

let paused = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const isPaused = () => paused;
export function setPaused(next: boolean) {
  paused = next;
  listeners.forEach((listener) => listener());
}
export const usePaused = () => useSyncExternalStore(subscribe, isPaused, () => false);
