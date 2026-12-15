import { useMemo, useRef, useState } from "react";
import type { BuildingId } from "./shared/types";
import { getCampus, useRequest } from "./shared/api";
import { AboutPanel } from "./panels/AboutPanel";
import { ToastHost } from "./panels/Toast";
import { Campus } from "./scene/Campus";
import { KeyboardTargets } from "./scene/KeyboardTargets";
import { HoverCard } from "./panels/HoverCard";
import { ViewSwitcher } from "./panels/ViewSwitcher";
import { TouchStick } from "./panels/TouchStick";
import { BuildingPanel } from "./panels/registry";
import { ErrorBoundary, SceneUnavailable } from "./shared/ErrorBoundary";
import { Button } from "@heroui/react";
import { CampusHeader, StatusStrip } from "./panels/StatusStrip";
import { TourCard } from "./panels/TourCard";
import { OnAirButton, VoicePageCard } from "./station/OnAirButton";
import { MiniPlayer } from "./station/MiniPlayer";
import { BadgeLabels } from "./scene/Badges";
import { GuidedTour } from "./scene/GuidedTour";
import { statusCounts } from "./state/tour";
import { useApp } from "./state/store";
import { LensControl, TimeScrubber } from "./panels/LensControl";
import { PaToast } from "./panels/PaToast";
import { PairChip, TrailMarkers } from "./scene/Trails";
import { lensScene, trailPlan } from "./state/lens";
import { useSheet } from "./panels/useSheet";

// The 3D campus fills the screen; the shell's panels float above it.
export function App() {
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutLink = useRef<HTMLButtonElement>(null);
  const [attempt, setAttempt] = useState(0);
  const campus = useRequest(() => getCampus("owner"), [attempt]);
  const counts =
    campus.status === "data"
      ? (Object.fromEntries(
          Object.entries(campus.data.buildings).map(([id, b]) => [id, b.count]),
        ) as Partial<Record<BuildingId, number>>)
      : undefined;
  // Lens seam: task 20 sets `lens` in the store; until then it stays off and these are the plain counts.
  const lens = useApp((s) => s.lens);
  const view = useApp((s) => s.view);
  const selected = useApp((s) => s.selected);
  const trail = useApp((s) => s.trail);
  const phone = useSheet();
  const data = campus.status === "data" ? campus.data : undefined;
  const plan = useMemo(() => {
    const stops = trail ? data?.trails?.[trail] : undefined;
    return stops ? trailPlan(stops, !!data?.pairs?.some((p) => p.purchase.id === trail)) : null;
  }, [trail, data]);
  const scene = useMemo(() => (data ? lensScene(data.buildings, data.coursesByBuilding, lens, plan) : undefined), [data, lens, plan]);
  const stats = statusCounts(campus.status === "data" ? campus.data : undefined, lens);
  return (
    <>
      <KeyboardTargets />
      <div className="fixed inset-0">
        <ErrorBoundary fallback={<SceneUnavailable />}>
          <Campus counts={counts} unavailable={campus.status === "error"} lens={scene} trail={plan} />
        </ErrorBoundary>
      </div>
      {campus.status === "error" && (
        <div role="alert" className="fixed top-36 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-2 text-sm text-paper shadow-lg">
          <span>Couldn&apos;t load the campus.</span>
          <Button size="sm" variant="secondary" onPress={() => setAttempt((n) => n + 1)}>
            Retry
          </Button>
        </div>
      )}
      <BadgeLabels counts={campus.status === "data" ? stats : undefined} bars={scene?.bars} />
      <TrailMarkers plan={plan} />
      <HoverCard info={campus.status === "data" ? campus.data.buildings : undefined} counts={stats} />
      <CampusHeader counts={stats} courses={campus.status === "data" ? campus.data.courses : undefined}>
        <button ref={aboutLink} aria-haspopup="dialog" aria-expanded={aboutOpen} aria-controls={aboutOpen ? "rhu-about" : undefined} className="rounded-full px-3 py-1.5 text-sm font-semibold underline hover:bg-ink/5" onClick={() => setAboutOpen(true)}>
          About
        </button>
      </CampusHeader>
      {view !== "first" && lens.kind === "off" && (
        <div className="pointer-events-auto fixed top-24 left-6 z-10 hidden md:block">
          <TourCard />
        </div>
      )}
      {/* Phone: the strip and the tour sit in a sheet at the bottom; an open panel covers it. */}
      {view === "orbit" && !selected && (
        <div className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 grid gap-3 rounded-t-3xl border-2 border-b-0 border-ink bg-paper px-4 pt-3 pb-4 shadow-xl md:hidden">
          <StatusStrip counts={stats} className="-mx-1 overflow-x-auto px-1 pb-1" />
          <TimeScrubber inline />
          <PairChip pairs={data?.pairs} inline />
          <TourCard compact />
        </div>
      )}
      {view !== "first" && <LensControl data={data} />}
      {!phone && view !== "first" && <TimeScrubber />}
      <PairChip pairs={data?.pairs} />
      <PaToast data={data} />
      <GuidedTour />
      <ViewSwitcher />
      <TouchStick />
      <BuildingPanel state={campus} />
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} migrationCount={campus.status === "data" ? campus.data.migrations?.count : undefined} restoreFocus={() => aboutLink.current} />}
      <MiniPlayer />
      <VoicePageCard />
      <OnAirButton />
      <ToastHost />
    </>
  );
}
