import { useEffect } from "react";
import { clearToast, useApp } from "../state/store";

export function ToastHost() {
  const msg = useApp((s) => s.toast);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(clearToast, 4000);
    return () => clearTimeout(t);
  }, [msg]);
  if (!msg) return null;
  return (
    <div role="status" className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-5 py-2 text-sm text-paper shadow-lg">
      {msg}
    </div>
  );
}
