import type { ComponentType, ReactNode } from "react";
import { BUILDINGS } from "../scene/layout";
import type { CampusPayload, RequestState } from "../shared/api";
import type { BuildingId } from "../shared/types";
import { select, useApp } from "../state/store";
import { BookstorePanel } from "./BookstorePanel";
import { LecturePanel } from "./LecturePanel";
import { LibraryPanel } from "./LibraryPanel";
import { AsyncBody, PanelShell } from "./PanelShell";
import { RegistrarPanel } from "./RegistrarPanel";
import { TrophyPanel } from "./TrophyPanel";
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
};

/** Renders the panel for the selected building; buildings without a panel yet get a placeholder in the shell. */
export function BuildingPanel({ state }: { state: RequestState<CampusPayload> }) {
  const selected = useApp((s) => s.selected);
  if (!selected) return null;
  const close = () => select(null);
  // The shop holds no year data, so it opens even while the campus payload loads or fails.
  if (selected === "bookstore") return <BookstorePanel onClose={close} />;
  const Panel = PANELS[selected];
  const label = BUILDINGS[selected].label;
  if (state.status === "data" && Panel) return <Panel data={state.data} onClose={close} />;
  return (
    <Shell label={label} onClose={close}>
      <AsyncBody state={state}>{() => <p>This wing is coming soon.</p>}</AsyncBody>
    </Shell>
  );
}

const Shell = ({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) => (
  <PanelShell title={label} onClose={onClose}>{children}</PanelShell>
);
