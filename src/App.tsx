import { useState } from "react";
import type { BuildingId } from "./shared/types";
import { getCampus, useRequest } from "./shared/api";
import { AboutPanel } from "./panels/AboutPanel";
import { ToastHost } from "./panels/Toast";
import { Campus } from "./scene/Campus";
import { KeyboardTargets } from "./scene/KeyboardTargets";
import { HoverCard } from "./panels/HoverCard";
import { ViewSwitcher } from "./panels/ViewSwitcher";
import { TouchStick } from "./panels/TouchStick";

// The 3D campus fills the screen; the shell's panels float above it.
export function App() {
  const [aboutOpen, setAboutOpen] = useState(false);
  const campus = useRequest(() => getCampus("owner"));
  const counts =
    campus.status === "data"
      ? (Object.fromEntries(
          Object.entries(campus.data.buildings).map(([id, b]) => [id, b.count]),
        ) as Partial<Record<BuildingId, number>>)
      : undefined;
  return (
    <>
      <KeyboardTargets />
      <div className="fixed inset-0">
        <Campus counts={counts} />
      </div>
      <HoverCard info={campus.status === "data" ? campus.data.buildings : undefined} />
      <main className="pointer-events-none relative z-10 p-6">
        <h1 className="font-heading text-3xl font-bold">Rabbit Hole U</h1>
        <button className="pointer-events-auto mt-2 underline" onClick={() => setAboutOpen(true)}>
          About
        </button>
      </main>
      <ViewSwitcher />
      <TouchStick />
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}
      <ToastHost />
    </>
  );
}
