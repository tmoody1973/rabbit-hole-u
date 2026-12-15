// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetAudio } from "../../src/station/audio";
import { PreviewButton } from "../../src/station/PreviewButton";
import * as preview from "../../src/station/preview";

vi.mock("../../src/station/preview", async (orig) => ({ ...(await orig<typeof import("../../src/station/preview")>()), resolvePreview: vi.fn() }));
const resolvePreview = vi.mocked(preview.resolvePreview);

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  static rejectPlay = false;
  src = "";
  paused = true;
  ended = false;
  playCalls: string[] = [];
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    this.playCalls.push(this.src);
    this.paused = false;
    return FakeAudio.rejectPlay ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}

const T = { artist: "Thundercat", title: "Distracted", previewUrl: null };
const URL1 = "https://audio-ssl.itunes.apple.com/found.m4a";

beforeEach(() => {
  FakeAudio.all = [];
  FakeAudio.rejectPlay = false;
  vi.stubGlobal("Audio", FakeAudio);
  resetAudio();
  resolvePreview.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PreviewButton states", () => {
  it("without a stored preview and not lazy it is only a search link", () => {
    render(<PreviewButton track={T} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: /Find on Apple Music/ }).getAttribute("href")).toContain("music.apple.com/us/search");
  });

  it("lazy: a lookup button plus the search link; pressing finds the preview and plays it", async () => {
    let finish!: (r: preview.Resolved) => void;
    resolvePreview.mockReturnValue(new Promise((r) => (finish = r)));
    render(<PreviewButton track={T} lazy />);
    expect(screen.getByRole("link", { name: /Find on Apple Music/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Look up preview of Distracted/ }));
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button").textContent).toContain("Finding");
    await act(async () => finish({ url: URL1 }));
    expect(FakeAudio.all[0]!.src).toBe(URL1);
    expect(screen.getByText(/Preview from Apple Music/)).toBeTruthy();
  });

  it("lazy: when nothing is found the button is replaced by the search link only", async () => {
    resolvePreview.mockResolvedValue({ searchUrl: "https://music.apple.com/us/search?term=x" });
    render(<PreviewButton track={T} lazy />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Look up preview/ })));
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("link", { name: /Find on Apple Music/ })).toBeTruthy();
  });

  it("primes the preview element inside the click, before the lookup answers (iOS Safari)", () => {
    resolvePreview.mockReturnValue(new Promise(() => {}));
    render(<PreviewButton track={T} lazy />);
    fireEvent.click(screen.getByRole("button", { name: /Look up preview/ }));
    expect(FakeAudio.all).toHaveLength(1);
    expect(FakeAudio.all[0]!.playCalls).toHaveLength(1); // the unlock, synchronous with the tap
  });

  it("when the browser refuses play() after the lookup it asks for another tap, which plays without a second lookup", async () => {
    resolvePreview.mockResolvedValue({ url: URL1 });
    FakeAudio.rejectPlay = true;
    render(<PreviewButton track={T} lazy />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Look up preview/ })));
    await act(async () => {});
    expect(screen.getByRole("button").textContent).toContain("Tap again to play");
    FakeAudio.rejectPlay = false;
    await act(async () => fireEvent.click(screen.getByRole("button")));
    expect(resolvePreview).toHaveBeenCalledTimes(1);
    const el = FakeAudio.all[0]!;
    expect(el.src).toBe(URL1);
    expect(el.paused).toBe(false);
  });

  it("a stored preview plays at once with attribution and a full-track link", () => {
    render(<PreviewButton track={{ ...T, previewUrl: URL1 }} fullUrl="https://music.apple.com/us/album/x/1" />);
    fireEvent.click(screen.getByRole("button", { name: /Play 30-second preview of Distracted/ }));
    expect(FakeAudio.all.at(-1)!.src).toBe(URL1);
    expect(screen.getByRole("link", { name: /Full track/ }).getAttribute("href")).toBe("https://music.apple.com/us/album/x/1");
  });
});
