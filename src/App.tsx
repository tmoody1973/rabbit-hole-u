import { useEffect, useMemo, useRef, useState } from "react";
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
import { SharedTranscript } from "./panels/TranscriptView";
import { sharedTranscriptId } from "./state/route";
import { ErrorBoundary, SceneUnavailable } from "./shared/ErrorBoundary";
import { Button } from "@heroui/react";
import { CampusHeader, StatusStrip } from "./panels/StatusStrip";
import { TourCard } from "./panels/TourCard";
import { OnAirButton, VoicePageCard } from "./station/OnAirButton";
import { MiniPlayer } from "./station/MiniPlayer";
import { BadgeLabels } from "./scene/Badges";
import { GuidedTour } from "./scene/GuidedTour";
import { statusCounts } from "./state/tour";
import { EnrollDialog } from "./panels/EnrollDialog";
import { VisitorCard } from "./panels/VisitorCard";
import { lightTower, select, setCampus, setTouring, setView, useApp, useIsVisitorCampus } from "./state/store";
import { LensControl, TimeScrubber } from "./panels/LensControl";
import { PaToast } from "./panels/PaToast";
import { PairChip, TrailMarkers } from "./scene/Trails";
import { lensScene, trailPlan } from "./state/lens";
import { useSheet } from "./panels/useSheet";
import { BuildingList } from "./panels/BuildingList";
import { WelcomePopup, markWelcomeSeen, shouldWelcome } from "./panels/WelcomePopup";

const DIM_FOR_VISITORS: BuildingId[] = ["lecture_hall", "trophy_case"]; // need the owner's accounts (C3)
const LANDING_TOWER_MS = 24 * 3600 * 1000;

/** A /t/<pageId> link opens the transcript alone: no campus request, no 3D scene. Anything else is the campus. */
export function App() {
  const shared = sharedTranscriptId();
  return shared ? <SharedTranscript pageId={shared} /> : <CampusApp />;
}

// The 3D campus fills the screen; the shell's panels float above it.
function CampusApp() {
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutLink = useRef<HTMLButtonElement>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(shouldWelcome);
  useEffect(() => { if (welcomeOpen) markWelcomeSeen(); }, [welcomeOpen]); // shown once: a reload does not nag
  const closeWelcome = () => setWelcomeOpen(false);
  const [attempt, setAttempt] = useState(0);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const { id: campusId, name } = useApp((s) => s.campus);
  const visitor = useIsVisitorCampus();
  const campus = useRequest(() => getCampus(campusId), [attempt, campusId]);
  const expired = visitor && campus.status === "error" && campus.http === 404;
  // The tower is lit on landing: it is the "enroll here" signal.
  useEffect(() => lightTower(LANDING_TOWER_MS), []);
  const counts =
    campus.status === "data"
      ? (Object.fromEntries(
          Object.entries(campus.data.buildings).map(([id, b]) => [id, visitor && DIM_FOR_VISITORS.includes(id as BuildingId) ? 0 : b.count]),
        ) as Partial<Record<BuildingId, number>>)
      : undefined;
  // Lens seam: task 20 sets `lens` in the store; until then it stays off and these are the plain counts.
  const lens = useApp((s) => s.lens);
  const view = useApp((s) => s.view);
  const selected = useApp((s) => s.selected);
  const trail = useApp((s) => s.trail);
  const phone = useSheet();
  const [lensSlot, setLensSlot] = useState<HTMLElement | null>(null); // where the Lens control sits on a phone: in the home sheet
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
          <Campus counts={counts} unavailable={campus.status === "error"} committee={campus.status === "data" && campus.data.degree ? campus.data.committee : undefined} lens={scene} trail={plan} />
        </ErrorBoundary>
      </div>
      {campus.status === "error" && (
        <div role="alert" className="fixed top-36 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-2 text-sm text-paper shadow-lg">
          {expired ? (
            // A visitor campus that is gone (7-day expiry or the sweep) never comes back: no Retry, enroll again or go back.
            <span>That campus has expired. Enroll again, or go back to Tarik&apos;s campus.</span>
          ) : (
            <>
              <span>Couldn&apos;t load the campus.</span>
              <Button size="sm" variant="secondary" onPress={() => setAttempt((n) => n + 1)}>
                Retry
              </Button>
            </>
          )}
        </div>
      )}
      <BadgeLabels counts={campus.status === "data" ? stats : undefined} bars={scene?.bars} wins={campus.status === "data" ? campus.data.placements?.winner : undefined} />
      <TrailMarkers plan={plan} />
      <HoverCard info={campus.status === "data" ? campus.data.buildings : undefined} counts={stats} />
      <CampusHeader counts={stats} courses={campus.status === "data" ? campus.data.courses : undefined}>
        <button ref={aboutLink} aria-haspopup="dialog" aria-expanded={aboutOpen} aria-controls={aboutOpen ? "rhu-about" : undefined} className="rounded-full px-3 py-1.5 text-sm font-semibold underline hover:bg-ink/5" onClick={() => setAboutOpen(true)}>
          About
        </button>
        <button type="button" aria-label="Welcome and how this works" className="rounded-full border-2 border-ink px-2.5 py-0.5 text-sm font-bold hover:bg-ink/5 max-md:hidden" onClick={() => setWelcomeOpen(true)}>
          ?
        </button>
        <button type="button" aria-label="Enroll with your GitHub username" className="rounded-full bg-ink px-3 py-1.5 text-sm font-bold text-paper" onClick={() => { select(null); setEnrollOpen(true); }}>
          <span className="md:hidden">Enroll</span>
          <span className="max-md:hidden">Enroll with your GitHub username</span>
        </button>
      </CampusHeader>
      {visitor && name && view === "orbit" && !phone && (
        <div className="pointer-events-none fixed top-24 left-6 z-10 max-h-[60vh] max-w-sm overflow-y-auto">
          <VisitorCard data={data} campusId={campusId} name={name} />
        </div>
      )}
      {view !== "first" && lens.kind === "off" && !visitor && (
        <div className="pointer-events-auto fixed top-24 left-6 z-10 hidden md:block">
          <TourCard />
        </div>
      )}
      {/* Phone: the strip, the building list, the lens and the tour sit in a sheet at the bottom; an open panel replaces it. */}
      {view === "orbit" && !selected && phone && (
        <div
          data-sheet-home
          className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 grid max-h-[46dvh] gap-3 overflow-y-auto rounded-t-3xl border-2 border-b-0 border-ink bg-paper px-4 pt-3 pb-[max(1rem,var(--sab))] shadow-xl"
        >
          <StatusStrip counts={stats} className="-mx-1 overflow-x-auto px-1 pb-1" />
          {visitor && name && <VisitorCard data={data} campusId={campusId} name={name} />}
          <BuildingList counts={stats} />
          <div ref={setLensSlot} />
          <TimeScrubber inline />
          <PairChip pairs={data?.pairs} inline />
          <TourCard compact />
        </div>
      )}
      {view !== "first" && <LensControl data={data} slot={phone ? lensSlot : undefined} />}
      {!phone && view !== "first" && <TimeScrubber />}
      <PairChip pairs={data?.pairs} />
      <PaToast data={data} />
      <GuidedTour />
      <ViewSwitcher />
      <TouchStick />
      <BuildingPanel state={campus} />
      {enrollOpen && (
        <EnrollDialog
          onClose={() => setEnrollOpen(false)}
          onEnrolled={(id, username) => { setEnrollOpen(false); setCampus(id, username); }}
        />
      )}
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} onWelcome={() => { setAboutOpen(false); setWelcomeOpen(true); }} migrationCount={campus.status === "data" ? campus.data.migrations?.count : undefined} restoreFocus={() => aboutLink.current} />}
      {welcomeOpen && (
        <WelcomePopup
          onClose={closeWelcome}
          onTour={() => { closeWelcome(); setView("orbit"); setTouring(true); }}
          onAsk={() => { closeWelcome(); select("station"); }}
        />
      )}
      <MiniPlayer />
      <VoicePageCard />
      {/* Desktop only: on a phone it lives in the Station panel's Studio A room, clear of the sheet and the player. */}
      <OnAirButton className="max-md:hidden" />
      <ToastHost />
    </>
  );
}
