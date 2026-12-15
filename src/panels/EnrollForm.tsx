import { Button } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { NAME_HELP, validUsername } from "../shared/enroll";

/** The username box (E2). Checks the name before any request goes out; `error` is the server's or the last run's complaint. */
export function EnrollForm({ busy, error, onSubmit }: { busy: boolean; error: string | null; onSubmit: (username: string) => void }) {
  const [value, setValue] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const u = validUsername(value);
    setLocal(u ? null : NAME_HELP);
    if (u) onSubmit(u);
  };
  const message = local ?? error;
  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <label htmlFor="rhu-enroll-name" className="font-bold">GitHub username</label>
      <div className="flex gap-3">
        <input
          id="rhu-enroll-name"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="your-username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? "rhu-enroll-err" : undefined}
          className="min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-ink bg-white px-4 text-base"
        />
        <Button type="submit" isDisabled={busy} className="min-h-12 rounded-2xl bg-ink px-6 font-bold text-paper">
          {busy ? "Enrolling" : "Enroll"}
        </Button>
      </div>
      {message && <p id="rhu-enroll-err" role="alert" className="text-sm font-bold text-red">{message}</p>}
    </form>
  );
}
