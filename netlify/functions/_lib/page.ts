// Parse, walk, prune and re-serialize OpenUI pages on the server. The browser renders the same text.
import { createParser } from "@openuidev/lang-core";
import { specComponents, specLibrary } from "../../../src/openui/spec";

// ponytail: the AST is loosely typed on purpose, lang-core's node types add nothing here.
export type Node = any;

const parser = createParser(specLibrary.toJSONSchema(), "TranscriptPage");

export function parsePage(openui: string): { root: Node | null; problems: string[] } {
  const r = parser.parse(openui);
  const problems = [
    ...(r.root ? [] : ["no root statement"]),
    ...r.meta.errors.map((e: Node) => `parse error: ${e.message ?? JSON.stringify(e)}`),
    ...r.meta.unresolved.map((n: string) => `undefined reference: ${n}`),
  ];
  if (r.root && r.root.typeName !== "TranscriptPage") problems.push("root must be TranscriptPage");
  return { root: r.root ?? null, problems };
}

const isElement = (v: Node) => v && typeof v === "object" && v.type === "element";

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
