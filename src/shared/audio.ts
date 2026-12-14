// Seam for the audio controller (Task 24). TrackPreview only talks to this interface.
export interface AudioController {
  play(previewUrl: string): void;
  stop(): void;
}

const stub: AudioController = { play: () => {}, stop: () => {} };
let current: AudioController = stub;
// The one playing source the controller does not own (a YouTube lecture); paused when anything else starts.
let foreignPause: (() => void) | null = null;

export const setAudioController = (c: AudioController): void => {
  current = c;
};
export const audio: AudioController & {
  /** A lecture started: stop the controller's audio and remember how to pause it. Returns a release function. */
  claim(pause: () => void): () => void;
} = {
  play: (url) => {
    const p = foreignPause;
    foreignPause = null;
    p?.();
    current.play(url);
  },
  stop: () => current.stop(),
  claim: (pause) => {
    const prior = foreignPause;
    foreignPause = pause;
    if (prior && prior !== pause) prior();
    current.stop();
    return () => {
      if (foreignPause === pause) foreignPause = null;
    };
  },
};
