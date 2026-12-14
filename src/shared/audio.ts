// Seam for the audio controller (Task 24). TrackPreview only talks to this interface.
export interface AudioController {
  play(previewUrl: string): void;
  stop(): void;
}

const stub: AudioController = { play: () => {}, stop: () => {} };
let current: AudioController = stub;

export const setAudioController = (c: AudioController): void => {
  current = c;
};
export const audio: AudioController = {
  play: (url) => current.play(url),
  stop: () => current.stop(),
};
