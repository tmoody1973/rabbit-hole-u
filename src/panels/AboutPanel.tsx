import type { ReactNode } from "react";
import { HowItsBuilt } from "./HowItsBuilt";
import { PanelShell } from "./PanelShell";

// Build-time fallback: how many migration folders ship with the app. The live campus payload's
// applied-migration count (N3) is authoritative and is passed in as a prop when known.
const BUILT_MIGRATIONS = Object.keys(
  import.meta.glob("../../netlify/database/migrations/*/migration.sql"),
).length;

export const HOWARD_LINE =
  "Campus layout inspired by Howard University, my alma mater. Not affiliated with or endorsed by the university.";
export const N5_LINE =
  "Voice runs on OpenAI Realtime with my own key because the gateway serves no realtime models. Every lookup the voice makes is a Netlify Function through the AI Gateway and Netlify Database.";
export const K7_LINE = "Merch is sold and fulfilled by Printful through a separate store.";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="grid gap-1">
    <h3 className="font-heading text-sm font-bold tracking-wide text-teal uppercase">{title}</h3>
    {children}
  </section>
);

export function AboutPanel({
  onClose,
  migrationCount,
  restoreFocus,
  onWelcome,
}: {
  onClose: () => void;
  /** Reopens the welcome popup (closing this panel first). */
  onWelcome?: () => void;
  migrationCount?: number;
  restoreFocus?: () => HTMLElement | null;
}) {
  const n = migrationCount ?? BUILT_MIGRATIONS;
  return (
    <PanelShell id="rhu-about" title="About Rabbit Hole U" eyebrow="Colophon" tone="slate" onClose={onClose} restoreFocus={restoreFocus}>
      {onWelcome && (
        <button type="button" onClick={onWelcome} className="w-fit rounded-full border-2 border-ink px-4 py-1.5 text-sm font-bold hover:bg-ink/5">
          Show the welcome again
        </button>
      )}
      <Section title="Where the year comes from">
        <p>
          GitHub repos and stars, YouTube playlists and transcripts, Devpost entries, Audible, Apple purchases,
          Rhythm Lab Radio airplay, Spotify saved episodes and my own podcast feeds. Every card links back to the
          original item.
        </p>
      </Section>
      <Section title="Built with">
        <ul className="list-disc pl-5">
          <li>Buildings and props: models generated with Meshy, then compressed in glTF Transform.</li>
          <li>Song previews and artwork: Apple Music (MusicKit on the Web). Full tracks open in Apple Music.</li>
          <li>Generated pages: OpenUI, drawn from a fixed set of components.</li>
          <li>Netlify AI Gateway for every model call, Netlify Database for every lookup, Netlify Functions in between.</li>
          <li>Prose quality gate: sloplint (MIT).</li>
        </ul>
      </Section>
      <HowItsBuilt />
      <Section title="How the year got in">
        <p>
          {n} migrations built this campus. The owner data lands as database migrations, applied on deploy.
        </p>
      </Section>
      <Section title="Voice">
        <p>{N5_LINE}</p>
      </Section>
      <Section title="Merch">
        <p>{K7_LINE}</p>
      </Section>
      <Section title="The campus">
        <p>{HOWARD_LINE}</p>
      </Section>
    </PanelShell>
  );
}
