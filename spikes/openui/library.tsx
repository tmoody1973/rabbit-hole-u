// Spike library for pre-build test 5: two content components plus a root.
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod";

const FactCard = defineComponent({
  name: "FactCard",
  description: "One fact from the year. itemId must be copied exactly from the retrieved items; never invent one.",
  props: z.object({ itemId: z.string(), title: z.string(), body: z.string() }),
  component: ({ props }) => (
    <article data-item-id={props.itemId} style={{ background: "#fff", border: "1px solid #1F2A2E", borderRadius: 12, padding: 16 }}>
      <h3 style={{ margin: 0, fontFamily: "Space Grotesk, sans-serif" }}>{props.title}</h3>
      <p style={{ margin: "8px 0 0" }}>{props.body}</p>
      <small style={{ color: "#3F4F57" }}>source: {props.itemId}</small>
    </article>
  ),
});

const Stat = defineComponent({
  name: "Stat",
  description: "A single number with a label, e.g. value \"214\" label \"repos starred\". itemId must come from the retrieved items.",
  props: z.object({ itemId: z.string(), value: z.string(), label: z.string() }),
  component: ({ props }) => (
    <div data-item-id={props.itemId} style={{ background: "#2F7F86", color: "#FBF7EF", borderRadius: 12, padding: 16 }}>
      <div style={{ fontSize: 32, fontWeight: 700 }}>{props.value}</div>
      <div>{props.label}</div>
    </div>
  ),
});

const Page = defineComponent({
  name: "Page",
  description: "Top-level page: a title and a list of Stat and FactCard blocks.",
  props: z.object({ title: z.string(), children: z.array(z.union([Stat.ref, FactCard.ref])) }),
  component: ({ props, renderNode }) => (
    <main style={{ maxWidth: 720, margin: "0 auto", display: "grid", gap: 12, fontFamily: "Inter, sans-serif" }}>
      <h1 style={{ fontFamily: "Space Grotesk, sans-serif", color: "#1F2A2E" }}>{props.title}</h1>
      {renderNode(props.children)}
    </main>
  ),
});

export const library = createLibrary({ id: "rhu-spike", root: "Page", components: [Page, Stat, FactCard] });
export default library;
