import { useState } from "react";
import { enroll } from "../shared/api";
import { EnrollForm } from "./EnrollForm";
import { EnrollProgress } from "./EnrollProgress";
import { PanelShell } from "./PanelShell";

type Phase = { kind: "form"; error: string | null } | { kind: "busy" } | { kind: "enrolling"; username: string; campusId: string };

/** E2: a GitHub username in, a visitor campus out. `onEnrolled` gets the campus id and the name once it is ready. */
export function EnrollDialog({ onClose, onEnrolled }: { onClose: () => void; onEnrolled: (campusId: string, username: string) => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "form", error: null });
  const start = async (username: string) => {
    setPhase({ kind: "busy" });
    const r = await enroll(username);
    // The server's own words for a refusal (bad name, busy, down); the box stays so the name can be fixed.
    setPhase("error" in r ? { kind: "form", error: r.error } : { kind: "enrolling", username, campusId: r.data.campusId });
  };
  return (
    <PanelShell title="Enroll at Rabbit Hole U" subtitle="Enroll with your GitHub username. Your public repos and stars from 2026 become a campus and a transcript. No sign-in." tone="ink" onClose={onClose}>
      {phase.kind === "enrolling" ? (
        <EnrollProgress
          username={phase.username}
          campusId={phase.campusId}
          onReady={(id) => onEnrolled(id, phase.username)}
          onRetry={() => void start(phase.username)}
          onBack={() => setPhase({ kind: "form", error: null })}
          onClose={onClose}
        />
      ) : (
        <EnrollForm busy={phase.kind === "busy"} error={phase.kind === "form" ? phase.error : null} onSubmit={(u) => void start(u)} />
      )}
    </PanelShell>
  );
}
