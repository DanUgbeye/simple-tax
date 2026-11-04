import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AppIcon } from "@/components/app-icon";
import { AuthLayout, RevealToggle } from "@/components/auth-layout";
import { FormField } from "@/components/kit";
import { PasscodePad } from "@/components/passcode-pad";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getHint, listProfiles, unlock, unlockWithRecovery, type Profile } from "@/lib/auth";

export const Route = createFileRoute("/lock")({ component: Lock });

type Mode = "picker" | "passcode" | "recovery";
const MAX_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;
const SYMBOLS: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };
const WORDS = ["zero", "one", "two", "three", "four"];

function initials(name: string) {
  return name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function Identity({ profile, size = 48, children }: { profile: Profile; size?: number; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <span className="flex items-center justify-center rounded-full bg-ink text-body font-semibold text-paper" style={{ width: size, height: size }} aria-hidden>
        {initials(profile.name)}
      </span>
      <p className="text-caption font-semibold text-ink">{profile.name}</p>
      {children}
    </div>
  );
}

/**
 * Lock screen (flows F24/F25, board row 02): pick a profile, enter its
 * passcode, or recover with the offline recovery code. Five wrong passcodes
 * start a 30-second cooldown.
 */
function Lock() {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [mode, setMode] = useState<Mode>("picker");
  const [selected, setSelected] = useState<Profile | null>(null);
  const [passcode, setPasscode] = useState("");
  const [reveal, setReveal] = useState(false);
  const [newPasscode, setNewPasscode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const list = listProfiles();
    setProfiles(list);
    if (list.length === 1) {
      setSelected(list[0] ?? null);
      setMode("passcode");
    }
  }, []);

  useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [lockedUntil]);

  const remaining = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const coolingDown = lockedUntil !== null && remaining > 0;

  function submitPasscode(code: string) {
    if (!selected || coolingDown) return;
    if (unlock(selected.id, code)) {
      navigate({ to: "/" });
      return;
    }
    const next = attempts + 1;
    setPasscode("");
    if (next >= MAX_ATTEMPTS) {
      setAttempts(0);
      setError(null);
      setNow(Date.now());
      setLockedUntil(Date.now() + COOLDOWN_SECONDS * 1000);
      return;
    }
    setAttempts(next);
    const left = MAX_ATTEMPTS - next;
    setError(`Incorrect passcode. ${(WORDS[left] ?? String(left)).replace(/^./, (c) => c.toUpperCase())} ${left === 1 ? "attempt" : "attempts"} left.`);
  }

  function submitRecovery() {
    if (!selected) return;
    if (newPasscode.length !== 6) {
      setError("New passcode must be 6 digits.");
      return;
    }
    if (unlockWithRecovery(selected.id, recoveryCode, newPasscode)) {
      navigate({ to: "/" });
      return;
    }
    setError("That recovery code doesn’t match this profile.");
  }

  function backToPicker() {
    setMode("picker");
    setSelected(null);
    setPasscode("");
    setNewPasscode("");
    setRecoveryCode("");
    setError(null);
    setHint(null);
    setAttempts(0);
  }

  if (mode === "picker") {
    return (
      <AuthLayout width={480}>
        <div className="space-y-1 text-center">
          <h1 className="text-title font-semibold tracking-[-0.5px] text-ink">Who’s using this?</h1>
          <p className="text-caption text-muted-foreground">Pick a profile, then enter its passcode.</p>
        </div>
        <div className="flex flex-col">
          {profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setSelected(p);
                setMode("passcode");
              }}
              className="flex items-center gap-3 border-b border-rule py-3 text-left hover:bg-wash/60"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-caption font-semibold text-paper" aria-hidden>
                {initials(p.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-control font-medium text-ink">{p.name}</span>
                <span className="block truncate text-caption text-muted-foreground">
                  {p.businessName ?? "Personal"} · {SYMBOLS[p.currency] ?? ""} {p.currency}
                </span>
              </span>
              <AppIcon name="chevron-right" className="text-muted-foreground" />
            </button>
          ))}
        </div>
        <Button variant="outline" onClick={() => navigate({ to: "/setup" })}>
          <AppIcon name="plus" />
          Add a profile
        </Button>
      </AuthLayout>
    );
  }

  if (!selected) return null;

  if (coolingDown) {
    const mmss = `00:${String(remaining).padStart(2, "0")}`;
    return (
      <AuthLayout width={400}>
        <Identity profile={selected} />
        <div className="space-y-1 text-center">
          <h1 className="text-intro font-semibold text-ink">Temporarily locked</h1>
          <p className="text-caption text-muted-foreground">Too many attempts. Try again in {mmss}. Your records remain safe.</p>
        </div>
        <Button disabled className="w-full">
          <AppIcon name="lock" />
          Unlock in {mmss}
        </Button>
        {profiles.length > 1 && (
          <Button variant="outline" onClick={backToPicker}>
            Choose another profile
          </Button>
        )}
      </AuthLayout>
    );
  }

  if (mode === "recovery") {
    return (
      <AuthLayout width={400}>
        <Identity profile={selected} />
        <div className="space-y-1 text-center">
          <h1 className="text-intro font-semibold text-ink">Recover profile</h1>
          <p className="text-caption text-muted-foreground">Enter your offline recovery code and choose a new passcode.</p>
        </div>
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            submitRecovery();
          }}
        >
          <FormField label="Recovery code" required>
            <Input
              value={recoveryCode}
              onChange={(e) => {
                setRecoveryCode(e.target.value);
                setError(null);
              }}
              placeholder="7K2QW-9XM4T-B8NDR-P3V6H-C5Y9F"
              className="font-mono tracking-wider"
              autoFocus
              autoComplete="off"
            />
          </FormField>
          <p className="label-mono">New passcode</p>
          <PasscodePad value={newPasscode} onChange={setNewPasscode} reveal={reveal} label="New six-digit passcode" />
          <RevealToggle reveal={reveal} onToggle={() => setReveal(!reveal)} />
          {error && (
            <p className="text-center text-caption text-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setError(null);
                setMode("passcode");
              }}
            >
              Back
            </Button>
            <Button type="submit" className="flex-1">
              Reset passcode & sign in
            </Button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout width={400}>
      <Identity profile={selected}>
        <p className="text-caption text-muted-foreground">{error ? "Incorrect passcode" : "Enter passcode"}</p>
      </Identity>
      <PasscodePad
        value={passcode}
        onChange={(v) => {
          setPasscode(v);
          if (v) setError(null);
        }}
        onComplete={submitPasscode}
        invalid={Boolean(error)}
        reveal={reveal}
        autoFocus
      />
      {error && (
        <p className="text-center text-caption text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-center gap-4 text-caption font-medium text-action">
        <button type="button" className="inline-flex h-8 items-center gap-1.5 hover:underline" onClick={() => setHint(getHint(selected.id))}>
          <AppIcon name="key-round" className="size-3.5" />
          Show hint
        </button>
        <button type="button" className="inline-flex h-8 items-center gap-1.5 hover:underline" onClick={() => setReveal(!reveal)}>
          <AppIcon name={reveal ? "eye-off" : "eye"} className="size-3.5" />
          {reveal ? "Hide" : "Show"} digits
        </button>
        <button
          type="button"
          className="h-8 hover:underline"
          onClick={() => {
            setError(null);
            setMode("recovery");
          }}
        >
          Forgot passcode?
        </button>
      </div>
      {hint !== null && (
        <p className="rounded-md bg-wash px-3 py-2 text-center text-caption text-muted-foreground">{hint ? `Hint · ${hint}` : "No hint saved for this profile."}</p>
      )}
      {profiles.length > 1 && (
        <button type="button" onClick={backToPicker} className="h-8 text-center text-caption font-medium text-muted-foreground hover:underline">
          Use another profile
        </button>
      )}
    </AuthLayout>
  );
}
