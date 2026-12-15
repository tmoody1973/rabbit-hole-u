// Picking the least robotic voice the browser has. Pure scoring, so it is unit-tested; the browser plumbing is below.
export interface VoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
}

/** Spoken at a touch under normal speed: the default rate reads like a screen reader. */
export const HOST_RATE = 0.95;

// macOS novelty voices and the low-quality "compact" builds.
const AVOID = /\b(?:compact|novelty|albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|princess|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

const RULES: [RegExp, number][] = [
  [/premium/i, 100],
  [/enhanced/i, 90],
  [/natural/i, 90],
  [/neural/i, 80],
  [/\b(samantha|ava|allison|zoe|evan|nathan|tom)\b/i, 70],
  [/google us english/i, 60],
];

export function scoreVoice(v: VoiceLike): number {
  if (!/^en([-_]|$)/i.test(v.lang) || AVOID.test(v.name)) return -1;
  let score = 0;
  for (const [re, pts] of RULES) if (re.test(v.name)) score += pts;
  return score && /^en[-_]us$/i.test(v.lang) ? score + 10 : score; // en-US breaks ties between equally named voices
}

/** The best English voice by name, or null when the browser has none worth choosing (it then uses its own default). */
export function pickHostVoice<T extends VoiceLike>(voices: readonly T[]): T | null {
  let best: T | null = null;
  let top = 0; // a plain English voice scores 0, which is no better than the default: only name-ranked voices win
  for (const v of voices) {
    const s = scoreVoice(v);
    if (s > top) (best = v), (top = s);
  }
  return best;
}

/**
 * Calls `then` with the voice list: at once when the browser already has it, else on `voiceschanged` (Chrome and
 * Safari load voices late), else after `ms` with whatever there is. Returns a cancel function.
 */
export function whenVoices(synth: Pick<SpeechSynthesis, "getVoices" | "addEventListener" | "removeEventListener"> | undefined, then: (voices: SpeechSynthesisVoice[]) => void, ms = 1200): () => void {
  const now = synth?.getVoices?.() ?? [];
  if (!synth || now.length || !synth.addEventListener) {
    then(now);
    return () => {};
  }
  let off = () => {};
  const fire = () => {
    off();
    then(synth.getVoices());
  };
  const t = setTimeout(fire, ms);
  synth.addEventListener("voiceschanged", fire);
  off = () => {
    clearTimeout(t);
    synth.removeEventListener("voiceschanged", fire);
  };
  return off;
}
