// Seam for the audio controller (Task 24: src/station/audio.ts installs itself here). TrackPreview only talks to this interface.
export interface AudioController {
  play(previewUrl: string): void;
  stop(): void;
  /** Optional: pause the episode for a foreign source (a lecture) and resume it when that source lets go. */
  duck?(reason: "video"): void;
  unduck?(reason: "video"): void;
}

const stub: AudioController = { play: () => {}, stop: () => {} };
let current: AudioController = stub;
// The one playing source the controller does not own (a YouTube lecture); paused when anything else starts.
let foreignPause: (() => void) | null = null;

export const setAudioController = (c: AudioController): void => {
  current = c;
};

/** Pause a claimed lecture, if any, and tell the controller the video no longer holds the episode down. */
const takeForeign = (): void => {
  const p = foreignPause;
  if (!p) return;
  foreignPause = null;
  p();
  current.unduck?.("video");
};

export const audio: AudioController & {
  /** A lecture started: stop the controller's audio and remember how to pause it. Returns a release function. */
  claim(pause: () => void): () => void;
  /** The episode player is starting: pause a playing lecture. */
  pauseForeign(): void;
} = {
  play: (url) => {
    takeForeign();
    current.play(url);
  },
  stop: () => current.stop(),
  pauseForeign: takeForeign,
  claim: (pause) => {
    const prior = foreignPause;
    foreignPause = pause;
    if (prior && prior !== pause) prior();
    // Duck first so stopping a preview cannot resume the episode for an instant.
    current.duck?.("video");
    current.stop();
    return () => {
      if (foreignPause !== pause) return;
      foreignPause = null;
      current.unduck?.("video");
    };
  },
};
