import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Renderer } from "@openuidev/react-lang";
import { library } from "./library";

function App() {
  const [state, setState] = useState<{ text: string | null; status: string }>({ text: null, status: "loading" });
  useEffect(() => {
    fetch("/api/spike/page").then((r) => r.json()).then((j) => {
      (window as any).__page = j;
      setState({ text: j.ok ? j.openui : null, status: j.ok ? "ok" : `rejected: ${j.error}` });
    });
  }, []);
  return (
    <div style={{ background: "#FBF7EF", minHeight: "100vh", padding: 24 }}>
      <p id="status">{state.status}</p>
      <Renderer library={library} response={state.text} onError={(e) => ((window as any).__errors = e)} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
