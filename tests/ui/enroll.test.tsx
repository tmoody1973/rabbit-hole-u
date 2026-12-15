// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EnrollDialog } from "../../src/panels/EnrollDialog";
import { validUsername } from "../../src/shared/enroll";
import { backToOwner, getState, isVisitorCampus, resetStore, select, setCampus, setLens, setTrail } from "../../src/state/store";

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
let calls: { url: string; body?: string }[] = [];
/** Answers /api/enroll POST once, then each GET /api/enroll?u= from `polls` in order (the last repeats). */
function server(post: unknown, polls: unknown[], postStatus = 200) {
  let n = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body as string | undefined });
    if (init?.method === "POST") return json(post, postStatus);
    return json(polls[Math.min(n++, polls.length - 1)]);
  }));
}
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  calls = [];
  resetStore();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("validUsername (E2, same rule as the server)", () => {
  it.each(["a", "octocat", "Octo-Cat", "a1-b2", "x".repeat(39)])("accepts %s", (u) => expect(validUsername(u)).toBe(u.toLowerCase()));
  it.each(["", " ", "-a", "a-", "a--b", "a b", "a_b", "x".repeat(40), "ünï", "a/b"])("rejects %j", (u) => expect(validUsername(u)).toBeNull());
  it("trims", () => expect(validUsername("  ada ")).toBe("ada"));
});

describe("campus in the store", () => {
  it("is the owner's until a visitor enrolls, and only then is a visitor campus", () => {
    expect(isVisitorCampus(getState())).toBe(false);
    setCampus("v_abc", "ada");
    expect(isVisitorCampus(getState())).toBe(true);
    expect(getState().campus).toEqual({ id: "v_abc", name: "ada" });
    backToOwner();
    expect(isVisitorCampus(getState())).toBe(false);
    expect(getState().campus.id).toBe("owner");
  });
  it("clears the open building, lens and trail when the campus changes", () => {
    select("library");
    setLens({ kind: "time", month: 3 });
    setTrail("t1");
    setCampus("v_abc", "ada");
    expect(getState().selected).toBeNull();
    expect(getState().lens).toEqual({ kind: "off" });
    expect(getState().trail).toBeNull();
  });
});

describe("EnrollDialog", () => {
  const open = (onEnrolled = vi.fn()) => {
    render(<EnrollDialog onClose={() => {}} onEnrolled={onEnrolled} />);
    return onEnrolled;
  };
  const submit = async (name: string) => {
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: name } });
    fireEvent.click(screen.getByRole("button", { name: "Enroll" }));
    await tick(0);
  };

  it("asks for a GitHub username and, on a bad one, explains and never calls the server", async () => {
    vi.useFakeTimers();
    server({}, []);
    open();
    expect(screen.getByText(/Enroll with your GitHub username/)).toBeTruthy();
    await submit("-bad-");
    expect(screen.getByRole("alert").textContent).toMatch(/1.+39|letters, numbers|hyphen/i);
    expect(calls).toHaveLength(0);
  });

  it("posts the lower-cased username and shows each step as it finishes (E2)", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_1", status: "enrolling" }, [
      { status: "enrolling", step: "repos" },
      { status: "enrolling", step: "courses" },
      { status: "enrolling", step: "transcript" },
    ]);
    open();
    await submit("Ada");
    expect(JSON.parse(calls[0].body!)).toEqual({ username: "ada" });
    const row = (name: RegExp) => screen.getByText(name).closest("li")!;
    await tick(0);
    expect(row(/Workshop stocked/).getAttribute("data-state")).toBe("active");
    expect(row(/Library shelved/).getAttribute("data-state")).toBe("pending");
    await tick(2500);
    // step "courses" means repos and stars are done, courses is running
    expect(row(/Workshop stocked/).getAttribute("data-state")).toBe("done");
    expect(row(/Library shelved/).getAttribute("data-state")).toBe("done");
    expect(row(/course catalog/).getAttribute("data-state")).toBe("active");
    expect(row(/Issuing your transcript/).getAttribute("data-state")).toBe("pending");
    await tick(2500);
    expect(row(/course catalog/).getAttribute("data-state")).toBe("done");
    expect(row(/Issuing your transcript/).getAttribute("data-state")).toBe("active");
  });

  it("hands the visitor campus over when the enrollment is ready", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_9", status: "enrolling" }, [{ status: "enrolling", step: "stars" }, { status: "ready", step: "done" }]);
    const onEnrolled = open();
    await submit("ada");
    await tick(2500);
    expect(onEnrolled).toHaveBeenCalledWith("v_9", "ada");
  });

  it("goes straight in when the server already has a fresh campus for that name (E4)", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_old", status: "ready" }, [{ status: "ready", step: "done" }]);
    const onEnrolled = open();
    await submit("ada");
    await tick(0);
    expect(onEnrolled).toHaveBeenCalledWith("v_old", "ada");
  });

  it("queued shows 'In line, starting in N s', counts down and asks again when the time is up", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_2", status: "queued" }, [
      { status: "queued", step: "repos", error: "queued", retryInSec: 12 },
      { status: "enrolling", step: "repos" },
    ]);
    open();
    await submit("ada");
    await tick(0);
    expect(screen.getByText("In line, starting in 12 s")).toBeTruthy();
    await tick(5000);
    expect(screen.getByText("In line, starting in 7 s")).toBeTruthy();
    const before = calls.length;
    await tick(7100);
    expect(calls.length).toBeGreaterThan(before);
    expect(screen.queryByText(/In line/)).toBeNull();
  });

  it("an unknown user gets its own message and a way to try again", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_3", status: "error" }, [{ status: "error", step: "repos", error: "unknown_user" }]);
    open();
    await submit("nobody-here");
    await tick(0);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t find a GitHub user named nobody-here/);
    expect(screen.getByRole("button", { name: "Try another name" })).toBeTruthy();
  });

  it("a user with no 2026 activity gets a different message (E3)", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_4", status: "enrolling" }, [{ status: "error", step: "repos", error: "no_2026_activity" }]);
    open();
    await submit("ada");
    await tick(2500);
    const msg = screen.getByRole("alert").textContent!;
    expect(msg).toMatch(/no public repos or stars from 2026/);
    expect(msg).not.toMatch(/couldn.t find/);
  });

  it("any other failure says the registrar could not finish and offers a retry that enrolls again", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_5", status: "enrolling" }, [{ status: "error", step: "stars", error: "failed" }]);
    open();
    await submit("ada");
    await tick(2500);
    expect(screen.getByRole("alert").textContent).toMatch(/couldn.t finish/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await tick(0);
    expect(calls.filter((c) => c.body).length).toBe(2);
  });

  it("shows the server's own message when the request is refused (502 is what enroll.ts answers), without a token anywhere", async () => {
    vi.useFakeTimers();
    server({ message: "The registrar could not take your enrollment. Try again." }, [], 502);
    open();
    await submit("ada");
    await tick(0);
    expect(screen.getByRole("alert").textContent).toMatch(/could not take your enrollment/);
    expect(calls.every((c) => !/token|authorization/i.test(c.url + (c.body ?? "")))).toBe(true);
  });

  it("stops polling after three minutes and says so, with Try again and Close", async () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    server({ campusId: "v_7", status: "enrolling" }, [{ status: "enrolling", step: "courses" }]);
    render(<EnrollDialog onClose={onClose} onEnrolled={() => {}} />);
    await submit("ada");
    await tick(170_000);
    expect(screen.queryByText(/Still working/)).toBeNull();
    await tick(15_000);
    expect(screen.getByRole("alert").textContent).toMatch(/Still working.+you can close this and come back/);
    const polls = calls.length;
    await tick(60_000);
    expect(calls.length).toBe(polls); // really stopped
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await tick(0);
    expect(calls.filter((c) => c.body).length).toBe(2);
  });

  it("closing the dialog mid-run stops the polling and the countdown (no timers left behind)", async () => {
    vi.useFakeTimers();
    server({ campusId: "v_8", status: "queued" }, [{ status: "queued", step: "repos", error: "queued", retryInSec: 5 }]);
    const { unmount } = render(<EnrollDialog onClose={() => {}} onEnrolled={() => {}} />);
    await submit("ada");
    await tick(0);
    expect(screen.getByText(/In line/)).toBeTruthy();
    const before = calls.length;
    unmount();
    await tick(30_000);
    expect(calls.length).toBe(before);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a poll that cannot reach the server says so and offers a retry instead of spinning forever", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init?: RequestInit) => {
      if (init?.method === "POST") return json({ campusId: "v_6", status: "enrolling" });
      throw new Error("offline");
    }));
    open();
    await submit("ada");
    await tick(2500);
    expect(screen.getByRole("alert").textContent).toMatch(/can.t be reached/);
  });
});

