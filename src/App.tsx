import { useEffect, useRef, useState } from "react";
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
import { EnrollDialog } from "./panels/EnrollDialog";
import { VisitorCard } from "./panels/VisitorCard";
import { lightTower, select, setCampus, useApp, useIsVisitorCampus } from "./state/store";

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
  return (
    <>
      <KeyboardTargets />
      <div className="fixed inset-0">
        <ErrorBoundary fallback={<SceneUnavailable />}>
          <Campus counts={counts} unavailable={campus.status === "error"} committee={campus.status === "data" && campus.data.degree ? campus.data.committee : undefined} />
        </ErrorBoundary>
      </div>
      {campus.status === "error" && (
        <div role="alert" className="fixed bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-2 text-sm text-paper shadow-lg">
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
      <HoverCard info={campus.status === "data" ? campus.data.buildings : undefined} />
      <main className="pointer-events-none relative z-10 p-6">
        <h1 className="font-heading text-3xl font-bold">Rabbit Hole U</h1>
        <button ref={aboutLink} aria-haspopup="dialog" aria-expanded={aboutOpen} aria-controls={aboutOpen ? "rhu-about" : undefined} className="pointer-events-auto mt-2 underline" onClick={() => setAboutOpen(true)}>
          About
        </button>
        {visitor && name && <VisitorCard data={campus.status === "data" ? campus.data : undefined} campusId={campusId} name={name} />}
        <button className="pointer-events-auto mt-3 block rounded-full bg-ink px-5 py-3 font-bold text-paper" onClick={() => { select(null); setEnrollOpen(true); }}>
          Enroll with your GitHub username
        </button>
      </main>
      <ViewSwitcher />
      <TouchStick />
      <BuildingPanel state={campus} />
      {enrollOpen && (
        <EnrollDialog
          onClose={() => setEnrollOpen(false)}
          onEnrolled={(id, username) => { setEnrollOpen(false); setCampus(id, username); }}
        />
      )}
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} restoreFocus={() => aboutLink.current} />}
      <ToastHost />
    </>
  );
}
