// "Play the countdown" requests (Studio A starter, countdown room). The countdown player (Task 26) subscribes here.
import { useSyncExternalStore } from "react";
import { primePreview } from "./audio";

let nonce = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const getCountdownRequest = (): number => nonce;
export const requestCountdown = (): void => {
  primePreview(); // callers are click handlers: unlock the preview element inside the tap, before the player mounts and starts
  nonce += 1;
  listeners.forEach((l) => l());
};
/** Increments each time someone asks for the countdown; 0 until then. */
export const useCountdownRequest = (): number => useSyncExternalStore(subscribe, getCountdownRequest, getCountdownRequest);
