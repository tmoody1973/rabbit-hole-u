import { useState } from "react";
import { AboutPanel } from "./panels/AboutPanel";
import { ToastHost } from "./panels/Toast";

// Shell only: the 3D scene (Task 15+) mounts behind the panels.
export function App() {
  const [aboutOpen, setAboutOpen] = useState(false);
  return (
    <main className="min-h-screen p-8">
      <h1 className="font-heading text-4xl font-bold">Rabbit Hole U</h1>
      <button className="mt-4 underline" onClick={() => setAboutOpen(true)}>
        About
      </button>
      {aboutOpen && <AboutPanel onClose={() => setAboutOpen(false)} />}
      <ToastHost />
    </main>
  );
}
