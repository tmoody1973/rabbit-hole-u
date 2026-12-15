// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookstorePanel } from "../../src/panels/BookstorePanel";
import { MERCH, PRICES_CONFIRMED, QUICK_STORE_URL, isOutsideUS, priceLabel } from "../../src/panels/merch";
import { ViewSwitcher } from "../../src/panels/ViewSwitcher";
import { BuildingPanel } from "../../src/panels/registry";
import { PRINTED, printFor } from "../../src/scene/outfit";
import { getState, resetOutfit, resetStore, select } from "../../src/state/store";

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  localStorage.clear();
  resetStore();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const IDS = ["crewneck", "hoodie", "tee", "cap", "tote", "mug", "sticker", "beanie"];
const root = join(__dirname, "..", "..");
const zone = (timeZone: string) =>
  vi.spyOn(Intl, "DateTimeFormat").mockImplementation(() => ({ resolvedOptions: () => ({ timeZone }) }) as Intl.DateTimeFormat);

describe("K2: the shelf", () => {
  it("lists the eight items, each with a photo, a name and a price", () => {
    render(<BookstorePanel onClose={() => {}} />);
    expect(MERCH.map((m) => m.id)).toEqual(IDS);
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(8);
    for (const [i, m] of MERCH.entries()) {
      const card = within(cards[i]!);
      expect(card.getByRole("heading", { name: m.name })).toBeTruthy();
      expect(card.getByText(priceLabel(m))).toBeTruthy();
      expect(card.getByRole("img").getAttribute("src")).toBe(m.photo);
    }
  });
  it("prices are guesses until the owner confirms them: no dollar figure is shown", () => {
    expect(PRICES_CONFIRMED).toBe(false);
    render(<BookstorePanel onClose={() => {}} />);
    for (const card of screen.getAllByRole("article")) {
      expect(within(card).getByText("See price in the store")).toBeTruthy();
      expect(card.textContent).not.toMatch(/[$]\d/);
    }
  });
  it("priceLabel shows the number only once prices are confirmed", () => {
    expect(priceLabel(MERCH[0]!, true)).toBe("$48");
    expect(priceLabel(MERCH[0]!, false)).toBe("See price in the store");
  });
  it("every photo file exists and is under 80 KB", () => {
    for (const m of MERCH) {
      expect(statSync(join(root, "public", m.photo)).size, m.photo).toBeLessThan(80 * 1024);
    }
  });
  it("opens from the registry without campus data (the shop holds no year data)", () => {
    select("bookstore");
    render(<BuildingPanel state={{ status: "loading" }} />);
    expect(screen.getByRole("heading", { name: "Bookstore" })).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(8);
  });
});

describe("K4: Buy is an outbound link and nothing else", () => {
  it("each Buy's rendered href is the store address, in a new tab with noopener noreferrer", () => {
    render(<BookstorePanel onClose={() => {}} />);
    expect(screen.getAllByRole("link", { name: /^Buy / })).toHaveLength(8);
    for (const m of MERCH) {
      const a = screen.getByRole("link", { name: `Buy ${m.name}` });
      expect(a.tagName).toBe("A");
      // The literal address, not MERCH[i].storeUrl: a wrong or empty constant must fail here.
      expect(a.getAttribute("href")).toBe("https://rabbitholeuniversity.printful.me/");
      expect(a.getAttribute("target")).toBe("_blank");
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });
  it("src/ and netlify/ hold no checkout, payment or Printful API code", () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== "migrations") walk(p); } // migrations hold the year's data rows (repo descriptions say "payment"), not code
        else if (/\.(tsx?|js|mjs|json|sql|css|html)$/.test(e.name) && /checkout|payment|printful\.com\/api/i.test(readFileSync(p, "utf8"))) hits.push(p);
      }
    };
    walk(join(root, "src"));
    walk(join(root, "netlify"));
    expect(hits).toEqual([]);
  });
  it("isOutsideUS reads the IANA zone name", () => {
    for (const z of ["Europe/London", "Asia/Tokyo"]) expect(isOutsideUS(z), z).toBe(true);
    for (const z of ["America/New_York", "America/Indiana/Indianapolis", "America/Los_Angeles", "Pacific/Honolulu", ""]) expect(isOutsideUS(z), z).toBe(false);
  });
  it("shows 'Ships within the US' when the time zone is outside the US", () => {
    zone("Europe/Paris");
    render(<BookstorePanel onClose={() => {}} />);
    expect(screen.getByText(/Ships within the US/)).toBeTruthy();
  });
  it("does not show it for a US time zone", () => {
    zone("America/Chicago");
    render(<BookstorePanel onClose={() => {}} />);
    expect(screen.queryByText(/Ships within the US/)).toBeNull();
  });
});

describe("K3: Try it on Tabs", () => {
  const tryOn = (name: string) =>
    fireEvent.click(within(screen.getByRole("heading", { name }).closest("article")!).getByRole("button", { name: /Try it on/ }));

  it("only wearables get a Try it on button (mug and sticker are shelf only)", () => {
    render(<BookstorePanel onClose={() => {}} />);
    expect(screen.getAllByRole("button", { name: /Try it on/ })).toHaveLength(5);
    expect(MERCH.filter((m) => m.wearable).map((m) => m.id)).toEqual(["crewneck", "hoodie", "tee", "cap", "tote"]);
  });
  it("sets the store outfit at once and keeps it through real view-switcher presses until reset", () => {
    render(<><BookstorePanel onClose={() => {}} /><ViewSwitcher /></>);
    tryOn("Cap");
    expect(getState().outfit).toBe("cap");
    for (const name of [/Walk with Tabs/, /First person/, /Orbit/]) fireEvent.click(screen.getByRole("radio", { name }));
    expect(getState().view).toBe("orbit");
    expect(getState().outfit).toBe("cap");
    fireEvent.click(screen.getByRole("button", { name: /Reset Tabs/ }));
    expect(getState().outfit).toBeNull();
  });
  it("the outfit is written to storage and rebuilt from it", () => {
    render(<BookstorePanel onClose={() => {}} />);
    tryOn("Tote bag");
    resetStore();
    expect(getState().outfit).toBe("tote");
    resetOutfit();
    resetStore();
    expect(getState().outfit).toBeNull();
  });
  it("a sweater offers teal, brick, cream and ink; picking one recolours Tabs", () => {
    render(<BookstorePanel onClose={() => {}} />);
    tryOn("Crewneck");
    expect(getState().outfit).toBe("crewneck");
    const group = screen.getByRole("radiogroup", { name: /Sweater colour/ });
    expect(within(group).getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual(["teal", "brick", "cream", "ink"]);
    fireEvent.click(within(group).getByRole("radio", { name: "brick" }));
    expect(getState().outfitColor).toBe("brick");
    expect(getState().outfit).toBe("crewneck");
  });
  it("clicking Try it on for the worn item takes it off", () => {
    render(<BookstorePanel onClose={() => {}} />);
    tryOn("Cap");
    tryOn("Cap");
    expect(getState().outfit).toBeNull();
  });
  it("the Try it on button is a thumb-sized target (K6)", () => {
    render(<BookstorePanel onClose={() => {}} />);
    for (const b of screen.getAllByRole("button", { name: /Try it on/ })) expect(b.className).toMatch(/min-h-12/);
  });
});

describe("scene side of K3 and K5", () => {
  it("only the three sweaters print; cap and tote are props", () => {
    expect([...PRINTED].sort()).toEqual(["crewneck", "hoodie", "tee"]);
  });
  it("picks a readable print per colour and the seal when no sweater is worn", () => {
    expect(printFor(null, "brick")).toEqual({ decal: "seal", color: "teal" });
    expect(printFor("cap", "ink")).toEqual({ decal: "seal", color: "teal" });
    expect(printFor("crewneck", "cream")).toEqual({ decal: "ink", color: "cream" });
    expect(printFor("hoodie", "ink")).toEqual({ decal: "light", color: "ink" });
    expect(printFor("tee", "brick")).toEqual({ decal: "ink", color: "brick" });
  });
});

describe("K6: one column on a phone", () => {
  it("the shelf is one column below 640px and two above", () => {
    render(<BookstorePanel onClose={() => {}} />);
    const cls = screen.getAllByRole("article")[0]!.parentElement!.className.split(" ");
    expect(cls).toContain("grid-cols-1");
    expect(cls).toContain("sm:grid-cols-2");
    expect(cls.some((c) => /^grid-cols-[2-9]$/.test(c))).toBe(false);
  });
});

describe("placeholders the owner must replace", () => {
  it("QUICK_STORE_URL is the real Quick Store", () => {
    expect(QUICK_STORE_URL).toBe("https://rabbitholeuniversity.printful.me/");
  });
  // TODO(owner): remove .skip once each item has its own product URL, a confirmed price and a Printful mockup photo.
  it.skip("merch has per-product urls and confirmed prices (OWNER TODO: only the store root exists so far)", () => {
    for (const m of MERCH) expect(m.storeUrl, m.id).not.toBe(QUICK_STORE_URL);
  });
});
