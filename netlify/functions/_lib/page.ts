// Parse, walk, prune and re-serialize OpenUI pages on the server. The browser renders the same text.
import { createParser } from "@openuidev/lang-core";
import { specComponents, specLibrary } from "../../../src/openui/spec";

// ponytail: the AST is loosely typed on purpose, lang-core's node types add nothing here.
export type Node = any;

const isElement = (v: Node) => v && typeof v === "object" && v.type === "element";

const parser = createParser(specLibrary.toJSONSchema(), "TranscriptPage");

const SHAPES: Record<string, Record<string, { safeParse: (v: unknown) => { success: boolean } }>> = Object.fromEntries(
  specComponents.map((c: Node) => [c.name, c.props.shape]),
);
const hasElement = (v: Node): boolean =>
  isElement(v) || (Array.isArray(v) ? v.some(hasElement) : v && typeof v === "object" ? Object.values(v).some(hasElement) : false);

/** The parser checks required fields and enums but not list sizes (StatRow 2 to 4); check each element's own props with zod. */
function propProblems(node: Node, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => propProblems(n, out));
  else if (isElement(node)) {
    for (const [k, v] of Object.entries<Node>(node.props)) {
      const shape = SHAPES[node.typeName]?.[k];
      if (shape && v != null && !hasElement(v) && !shape.safeParse(v).success) out.push(`${node.typeName}.${k} is not valid`);
      propProblems(v, out);
    }
  } else if (node && typeof node === "object") Object.values(node).forEach((n) => propProblems(n, out));
  return out;
}

export function parsePage(openui: string): { root: Node | null; problems: string[] } {
  const r = parser.parse(openui);
  const problems = [
    ...(r.root ? [] : ["no root statement"]),
    ...r.meta.errors.map((e: Node) => `parse error: ${e.message ?? JSON.stringify(e)}`),
    ...r.meta.unresolved.map((n: string) => `undefined reference: ${n}`),
  ];
  if (r.root && r.root.typeName !== "TranscriptPage") problems.push("root must be TranscriptPage");
  if (r.root) problems.push(...propProblems(r.root));
  return { root: r.root ?? null, problems };
}


/** Every string `itemId` anywhere under `node`, in document order. */
export function collectItemIds(node: Node, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => collectItemIds(n, out));
  else if (isElement(node)) collectItemIds(node.props, out);
  else if (node && typeof node === "object") {
    if (typeof node.itemId === "string") out.push(node.itemId);
    Object.values(node).forEach((n) => collectItemIds(n, out));
  }
  return out;
}

/** Removes every element or object whose itemId is in `failing`, and any element left with an emptied list. */
export function prune(node: Node, failing: Set<string>): Node | null {
  if (Array.isArray(node)) return node.map((n) => prune(n, failing)).filter((n) => n !== null);
  const hit = (o: Node) => typeof o?.itemId === "string" && failing.has(o.itemId);
  if (isElement(node)) {
    if (hit(node.props)) return null;
    const props: Record<string, Node> = {};
    for (const [k, v] of Object.entries<Node>(node.props)) {
      const next = prune(v, failing);
      if (Array.isArray(v) && v.length > 0 && next.length === 0 && node.typeName !== "TranscriptPage") return null;
      props[k] = next;
    }
    return { ...node, props };
  }
  if (node && typeof node === "object") {
    if (hit(node)) return null;
    return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, prune(v, failing)]));
  }
  return node;
}

const ORDER: Record<string, string[]> = Object.fromEntries(
  specComponents.map((c: Node) => [c.name, Object.keys(c.props.shape)]),
);

function val(v: Node): string {
  if (v === undefined || v === null) return "null";
  if (Array.isArray(v)) return `[${v.map(val).join(", ")}]`;
  if (isElement(v)) {
    const args = (ORDER[v.typeName] ?? []).map((k) => v.props[k]);
    while (args.length > 0 && (args[args.length - 1] === undefined || args[args.length - 1] === null)) args.pop();
    return `${v.typeName}(${args.map(val).join(", ")})`;
  }
  if (typeof v === "object") return `{${Object.entries(v).map(([k, x]) => `${k}: ${val(x)}`).join(", ")}}`;
  return JSON.stringify(v);
}

/** One-statement OpenUI text for a parsed page (nested components inline). */
export const serialize = (root: Node): string => `root = ${val(root)}`;

const isHttp = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);

/**
 * Links on a page come from the stored items, never from the model: `url` and `fullUrl` are overwritten with the
 * item's own url (dropped if that is not http/https), and other link fields keep only http/https values.
 */
export type Media = Map<string, { previewUrl?: string; artworkUrl?: string }>;

export function fixUrls(node: Node, urls: Map<string, string>, media: Media = new Map()): Node {
  if (Array.isArray(node)) return node.map((n) => fixUrls(n, urls, media));
  if (isElement(node)) return { ...node, props: fixUrls(node.props, urls, media) };
  if (!node || typeof node !== "object") return node;
  const id = typeof node.itemId === "string" ? node.itemId : null;
  const out: Record<string, Node> = {};
  for (const [k, v] of Object.entries<Node>(node)) {
    if (k === "url" || k === "fullUrl") {
      const own = id ? urls.get(id) : undefined;
      if (isHttp(own)) out[k] = own;
    } else if (k === "previewUrl" || k === "artworkUrl") {
      // Like url: the model never supplies these. They come from the item's own meta, or are dropped.
      const own = id ? media.get(id)?.[k] : undefined;
      if (isHttp(own)) out[k] = own;
    } else out[k] = fixUrls(v, urls, media);
  }
  return out;
}

/** The page with its top-level answer sentence removed (the blocks stay). */
export const dropAnswer = (root: Node): Node => ({ ...root, props: { ...root.props, answer: undefined } });
