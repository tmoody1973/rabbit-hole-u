import type { ReactNode } from "react";

/** Each claim here was checked against the code (netlify/functions, netlify/edge-functions, netlify/database); tests/ui/how-its-built.test.tsx guards the ids and file names. */
export const PRIMITIVE_CARDS: { id: string; title: string; body: ReactNode }[] = [
  {
    id: "ai-gateway",
    title: "AI Gateway",
    body: (
      <>
        Every model call except the live voice goes through the Netlify AI Gateway, with four providers and one job each.
        Anthropic claude-sonnet-5-5 writes the pages and chairs the thesis committee. Google gemini-3.8-flash classifies and
        reranks questions and checks each page as a second examiner. OpenAI gpt-6.1-sol and OpenRouter deepseek/deepseek-v4-flash
        sit on the committee that votes on each degree.
      </>
    ),
  },
  {
    id: "database",
    title: "Netlify Database",
    body: (
      <>
        Postgres holds the items, courses, pages and receipts. Retrieval is full-text search: a generated tsvector column
        with a GIN index, queried with websearch_to_tsquery. pgvector is enabled but unused, because the gateway served no
        embeddings. The year itself arrived as 12 owner data migrations that Netlify applies on deploy: 3,993 items from 12 sources.
      </>
    ),
  },
  {
    id: "functions",
    title: "Functions",
    body: (
      <>
        Eight functions. ask answers a question with a cited page, campus and page read what is stored, and music-token signs
        the Apple Music developer token. enroll starts a visitor campus and enroll-background (a background function) builds
        it. expire-visitors runs daily and removes campuses past seven days. voice-token mints a two-minute OpenAI Realtime key.
      </>
    ),
  },
  {
    id: "edge",
    title: "Edge Functions",
    body: (
      <>
        Two edge functions. share-meta runs on /t/* and adds a title, description and image to a shared transcript link, so a
        pasted link previews as the degree card. og draws that 1200 by 630 image at /og/*, with satori and resvg-wasm.
      </>
    ),
  },
  {
    id: "voice",
    title: "Voice, honestly",
    body: (
      <>
        Voice runs over OpenAI Realtime directly (WebRTC), not through the gateway, because the gateway served no realtime
        models. A Netlify Function mints the short-lived token, and each lookup the voice makes calls /api/ask.
      </>
    ),
  },
  {
    id: "rule",
    title: "The rule behind every page",
    body: (
      <>
        Every fact on a generated page carries an itemId that came from retrieval. A page that cites anything else is
        rejected, and a second model from a different provider then checks that each cited fact matches its item.
      </>
    ),
  },
];

/** "How it's built: the Netlify primitives": one short card per primitive, scannable on a phone. */
export function HowItsBuilt() {
  return (
    <section aria-label="How it's built" className="grid gap-2">
      <h3 className="font-heading text-sm font-bold tracking-wide text-teal uppercase">How it&apos;s built: the Netlify primitives</h3>
      <div className="grid gap-2">
        {PRIMITIVE_CARDS.map((c) => (
          <article key={c.id} data-primitive={c.id} className="grid gap-1 rounded-xl border border-[#D9CBAA] bg-white px-3 py-2.5">
            <h4 className="font-heading text-sm font-bold">{c.title}</h4>
            <p className="text-sm">{c.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
