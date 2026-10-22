import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PasscodePad } from "@/components/passcode-pad";
import { ProfileCard } from "@/components/profile-card";
import { AppIcon } from "@/components/app-icon";
import {
  getHint,
  listProfiles,
  unlock,
  unlockWithRecovery,
  type Profile,
} from "@/lib/auth";

export const Route = createFileRoute("/lock")({ component: Lock });

type Mode = "picker" | "passcode" | "recovery";
const MAX_ATTEMPTS = 5;

/**
 * Lock screen (flow F24) + recovery (F25): pick a profile, enter the
 * 6-digit passcode, or recover with the offline recovery code.
 */
function Lock() {
  const navigate = useNavigate();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [mode, setMode] = useState<Mode>("picker");
  const [selected, setSelected] = useState<Profile | null>(null);
  const [passcode, setPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    const list = listProfiles();
    setProfiles(list);
    if (list.length === 1) {
      setSelected(list[0] ?? null);
      setMode("passcode");
    }
  }, []);

  function initials(name: string) {
    return name
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  }

  function submitPasscode(code: string) {
    if (!selected) return;
    if (unlock(selected.id, code)) {
      navigate({ to: "/" });
      return;
    }
    const next = attempts + 1;
    setAttempts(next);
    setError(
      next >= MAX_ATTEMPTS
        ? "Too many attempts. Wait 30 seconds and try again."
        : `Wrong passcode. ${MAX_ATTEMPTS - next} ${MAX_ATTEMPTS - next === 1 ? "attempt" : "attempts"} left.`,
    );
    setPasscode("");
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
    setError("That recovery code doesn't match this profile.");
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

  return (
    <div className="flex min-h-screen items-center justify-center bg-wash p-6 print:hidden">
      <div className="w-full max-w-sm">
        {mode === "picker" && (
          <div className="space-y-5">
            <div className="space-y-1 text-center">
              <p className="flex items-baseline justify-center text-[17px] font-bold tracking-tight text-ink">
                SimpleTax<span className="text-action">.</span>
              </p>
              <h1 className="text-xl font-semibold tracking-tight text-ink">Who's using this?</h1>
              <p className="text-sm text-muted-foreground">
                Pick a profile, then enter its passcode.
              </p>
            </div>
            <div className="space-y-2">
              {profiles.map((p) => (
                <ProfileCard
                  key={p.id}
                  name={p.name}
                  businessName={p.businessName}
                  currency={p.currency}
                  onClick={() => {
                    setSelected(p);
                    setMode("passcode");
                  }}
                />
              ))}
              <button
                type="button"
                onClick={() => navigate({ to: "/setup" })}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-rule bg-paper p-4 text-sm font-medium text-action hover:bg-wash"
              >
                <AppIcon name="plus" />
                Add a profile
              </button>
            </div>
          </div>
        )}

        {mode === "passcode" && selected && (
          <div className="space-y-5 rounded-xl border border-rule bg-paper p-8">
            <div className="flex flex-col items-center gap-2 text-center">
              <Avatar className="size-12">
                <AvatarFallback className="bg-ink text-base font-semibold text-paper">
                  {initials(selected.name)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-[15px] font-semibold text-ink">{selected.name}</p>
                <p className="text-[13px] text-muted-foreground">Enter passcode</p>
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <PasscodePad
                value={passcode}
                onChange={(v) => {
                  setPasscode(v);
                  setError(null);
                }}
                onComplete={submitPasscode}
                invalid={Boolean(error)}
                autoFocus
              />
              {error && <p className="text-xs text-danger">{error}</p>}
            </div>
            <div className="flex items-center justify-center gap-4 text-[13px] font-medium text-action">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 hover:underline"
                onClick={() => setHint(getHint(selected.id))}
              >
                <AppIcon name="key-round" className="size-3.5" />
                Show hint
              </button>
              <button type="button" className="hover:underline" onClick={() => setMode("recovery")}>
                Forgot passcode?
              </button>
            </div>
            {hint !== null && (
              <p className="rounded-md bg-wash px-3 py-2 text-center text-xs text-muted-foreground">
                {hint ? `Hint · ${hint}` : "No hint saved for this profile."}
              </p>
            )}
            {profiles.length > 1 && (
              <button
                type="button"
                onClick={backToPicker}
                className="w-full text-center text-[13px] font-medium text-muted-foreground hover:underline"
              >
                Use another profile
              </button>
            )}
          </div>
        )}

        {mode === "recovery" && selected && (
          <div className="space-y-5 rounded-xl border border-rule bg-paper p-8">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink">Recover profile</h1>
              <p className="text-sm text-muted-foreground">
                Enter your offline recovery code and choose a new passcode.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recovery">Recovery code</Label>
              <Input
                id="recovery"
                value={recoveryCode}
                onChange={(e) => {
                  setRecoveryCode(e.target.value);
                  setError(null);
                }}
                placeholder="7K2QW-9XM4T-B8NDR-P3V6H-C5Y9F"
                className="font-mono text-sm tracking-wider"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>New passcode</Label>
              <PasscodePad value={newPasscode} onChange={setNewPasscode} />
            </div>
            {error && <p className="text-xs text-danger">{error}</p>}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setMode("passcode")}>
                Back
              </Button>
              <Button className="flex-1" onClick={submitRecovery}>
                Reset passcode & sign in
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
