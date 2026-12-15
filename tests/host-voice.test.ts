import { describe, expect, it, vi } from "vitest";
import { pickHostVoice, whenVoices } from "../src/station/hostVoice";

const v = (name: string, lang = "en-US") => ({ name, lang });

describe("pickHostVoice", () => {
  it("prefers premium and enhanced voices over a plain named one", () => {
    const list = [v("Samantha"), v("Ava (Premium)"), v("Allison (Enhanced)")];
    expect(pickHostVoice(list)?.name).toBe("Ava (Premium)");
    expect(pickHostVoice(list.slice(0, 1) as never)?.name).toBe("Samantha");
  });
  it("likes natural/neural voices and Google US English", () => {
    expect(pickHostVoice([v("Google US English"), v("Microsoft Aria Online (Natural)")])?.name).toContain("Natural");
    expect(pickHostVoice([v("Alex"), v("Google US English")])?.name).toBe("Google US English");
  });
  it("avoids novelty and compact voices, even when they are the only English ones", () => {
    expect(pickHostVoice([v("Zarvox"), v("Bad News"), v("Samantha (Compact)"), v("Morgan Freeman Fan")])).toBeNull();
  });
  it("ignores non-English voices and returns null for an empty or unremarkable list", () => {
    expect(pickHostVoice([v("Amelie (Premium)", "fr-FR")])).toBeNull();
    expect(pickHostVoice([])).toBeNull();
    expect(pickHostVoice([v("Daniel", "en-GB")])).toBeNull();
  });
  it("breaks ties toward en-US", () => {
    expect(pickHostVoice([v("Allison", "en-GB"), v("Allison", "en-US")])?.lang).toBe("en-US");
  });
});

describe("whenVoices", () => {
  it("answers at once when the list is there, or when the browser has no events", () => {
    const then = vi.fn();
    whenVoices({ getVoices: () => [v("Ava") as never], addEventListener: vi.fn(), removeEventListener: vi.fn() }, then);
    expect(then).toHaveBeenCalledWith([expect.objectContaining({ name: "Ava" })]);
    const t2 = vi.fn();
    whenVoices(undefined, t2);
    expect(t2).toHaveBeenCalledWith([]);
  });
  it("waits for voiceschanged when the list is empty, once, and can be cancelled", () => {
    vi.useFakeTimers();
    let voices: unknown[] = [];
    const handlers: (() => void)[] = [];
    const synth = { getVoices: () => voices as never, addEventListener: (_: string, f: () => void) => void handlers.push(f), removeEventListener: vi.fn() };
    const then = vi.fn();
    whenVoices(synth as never, then);
    expect(then).not.toHaveBeenCalled();
    voices = [v("Ava")];
    handlers[0]!();
    vi.advanceTimersByTime(5000);
    expect(then).toHaveBeenCalledTimes(1);
    const late = vi.fn();
    const cancel = whenVoices({ ...synth, getVoices: () => [] as never } as never, late);
    cancel();
    vi.advanceTimersByTime(5000);
    expect(late).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
  it("gives up after the timeout and speaks with what there is", () => {
    vi.useFakeTimers();
    const then = vi.fn();
    whenVoices({ getVoices: () => [] as never, addEventListener: vi.fn(), removeEventListener: vi.fn() }, then, 1000);
    vi.advanceTimersByTime(1001);
    expect(then).toHaveBeenCalledWith([]);
    vi.useRealTimers();
  });
});
