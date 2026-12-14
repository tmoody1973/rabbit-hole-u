// "Play the countdown" requests (Studio A starter, countdown room). The countdown player (Task 26) subscribes here.
import { useSyncExternalStore } from "react";

let nonce = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const getCountdownRequest = (): number => nonce;
export const requestCountdown = (): void => {
  nonce += 1;
  listeners.forEach((l) => l());
};
/** Increments each time someone asks for the countdown; 0 until then. */
export const useCountdownRequest = (): number => useSyncExternalStore(subscribe, getCountdownRequest, getCountdownRequest);
