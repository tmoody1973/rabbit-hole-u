import { Button } from "@heroui/react";
import type { ReactNode } from "react";
import type { RequestState } from "../shared/api";

const TONE = { ink: "bg-ink", teal: "bg-teal", brick: "bg-brick", violet: "bg-violet", slate: "bg-slate" } as const;

/** Right-hand building panel: colored header, close button, scrolling cream body. */
export function PanelShell({
  title,
  eyebrow,
  subtitle,
  tone = "teal",
  onClose,
  children,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  tone?: keyof typeof TONE;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label={title}
      className="fixed inset-y-3 right-3 z-20 flex w-[min(34rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border-2 border-ink bg-[#faf3e6] shadow-xl"
    >
      <header className={`${TONE[tone]} flex items-start justify-between gap-4 px-6 py-5 text-paper`}>
        <div>
          {eyebrow && <p className="text-xs font-bold tracking-wide text-gold uppercase">{eyebrow}</p>}
          <h2 className="font-heading text-2xl font-bold">{title}</h2>
          {subtitle && <p className="mt-1 text-sm opacity-90">{subtitle}</p>}
        </div>
        <Button isIconOnly aria-label="Close panel" variant="secondary" className="rounded-full" onPress={onClose}>
          ×
        </Button>
      </header>
      <div className="grid flex-1 content-start gap-4 overflow-y-auto px-6 py-5">{children}</div>
    </aside>
  );
}

/** Loading, error (always a readable message, never blank) or data. */
export function AsyncBody<T>({ state, children }: { state: RequestState<T>; children: (data: T) => ReactNode }) {
  if (state.status === "loading") return <p className="text-slate" role="status">Pulling the files…</p>;
  if (state.status === "error")
    return (
      <p role="alert" className="rounded-2xl border border-red/40 bg-red/10 px-4 py-3 text-ink">
        {state.error}
      </p>
    );
  return <>{children(state.data)}</>;
}
