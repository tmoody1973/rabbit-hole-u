import type { ComponentType, ReactNode } from "react";
import { BUILDINGS } from "../scene/layout";
import type { CampusPayload, RequestState } from "../shared/api";
import type { BuildingId } from "../shared/types";
import { select, useApp, useIsVisitorCampus } from "../state/store";
import { NEEDS_OWNER } from "./VisitorCard";
import { BookstorePanel } from "./BookstorePanel";
import { LecturePanel } from "./LecturePanel";
import { LibraryPanel } from "./LibraryPanel";
import { AsyncBody, PanelShell } from "./PanelShell";
import { RegistrarPanel } from "./RegistrarPanel";
import { TrophyPanel } from "./TrophyPanel";
import { StationPanel } from "./StationPanel";
import { WorkshopPanel } from "./WorkshopPanel";

export interface PanelProps {
  data: CampusPayload;
  onClose: () => void;
}

/** The one shared touch point: other panel tasks add a line here. */
export const PANELS: Partial<Record<BuildingId, ComponentType<PanelProps>>> = {
  workshop: WorkshopPanel,
  library: LibraryPanel,
  lecture_hall: LecturePanel,
  trophy_case: TrophyPanel,
  registrar: RegistrarPanel,
  station: StationPanel,
};

/** Renders the panel for the selected building; buildings without a panel yet get a placeholder in the shell. */
export function BuildingPanel({ state }: { state: RequestState<CampusPayload> }) {
  const selected = useApp((s) => s.selected);
  const visitor = useIsVisitorCampus();
  const campusId = useApp((s) => s.campus.id);
  if (!selected) return null;
  const close = () => select(null);
  // The shop holds no year data, so it opens even while the campus payload loads or fails.
  if (selected === "bookstore") return <BookstorePanel onClose={close} />;
  const label = BUILDINGS[selected].label;
  // C3: these wings need the owner's accounts, so a visitor's campus never opens the owner's data in them.
  if (visitor && (selected === "lecture_hall" || selected === "trophy_case")) {
    return (
      <Shell label={label} onClose={close}>
        <p className="font-bold">Not enrolled</p>
        <p>{NEEDS_OWNER}</p>
      </Shell>
    );
  }
  const Panel = PANELS[selected];
  if (state.status === "data" && Panel) return <Panel key={campusId} data={state.data} onClose={close} />; // keyed so a campus switch resets panel state (M6)
  return (
    <Shell label={label} onClose={close}>
      <AsyncBody state={state}>{() => <p>This wing is coming soon.</p>}</AsyncBody>
    </Shell>
  );
}

const Shell = ({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) => (
  <PanelShell title={label} onClose={onClose}>{children}</PanelShell>
);
