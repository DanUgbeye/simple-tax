import { Fragment, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PasscodePad } from "@/components/passcode-pad";
import { AppIcon } from "@/components/app-icon";
import { createProfile, unlock, listProfiles } from "@/lib/auth";

export const Route = createFileRoute("/setup")({ component: Setup });

/** First-run wizard (flow F23): profile → passcode → recovery code. */
const CURRENCIES = [
  { value: "NGN", label: "₦  Nigerian Naira (NGN)" },
  { value: "USD", label: "$  US Dollar (USD)" },
  { value: "GBP", label: "£  British Pound (GBP)" },
  { value: "EUR", label: "€  Euro (EUR)" },
];

function WizardSteps({ current }: { current: number }) {
  const labels = ["Profile", "Passcode", "Recovery"];
  return (
    <div className="flex items-center gap-2">
      {labels.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <span className="h-px w-5 bg-rule" />}
          <span
            className={
              i === current
                ? "flex size-5 items-center justify-center rounded-full bg-action text-[11px] font-medium text-paper"
                : "flex size-5 items-center justify-center rounded-full border border-rule text-[11px] font-medium text-muted-foreground"
            }
          >
            {i + 1}
          </span>
          <span
            className={
              i === current
                ? "text-xs font-medium text-ink"
                : "text-xs text-muted-foreground"
            }
          >
            {label}
          </span>
        </Fragment>
      ))}
    </div>
  );
}

function Setup() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);

  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [currency, setCurrency] = useState("NGN");

  const [passcode, setPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [hint, setHint] = useState("");

  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState(false);

  const passcodesMatch = passcode.length === 6 && passcode === confirmPasscode;

  function startRecovery() {
    if (!passcodesMatch) return;
    const { recoveryCode: code } = createProfile({
      name,
      businessName,
      currency,
      passcode,
      hint,
    });
    setRecoveryCode(code);
    setStep(2);
  }

  function finish() {
    if (!savedOffline || !recoveryCode) return;
    // createProfile already stored the profile; unlock to start the session.
    const mine = listProfiles().at(-1);
    if (mine && unlock(mine.id, passcode)) {
      toast.success(`Welcome, ${name.split(" ")[0]}`);
      navigate({ to: "/" });
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-wash p-6 print:hidden">
      <div className="w-full max-w-md space-y-6 rounded-xl border border-rule bg-paper p-8">
        <div className="space-y-4">
          <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
            SimpleTax / Setup
          </p>
          <WizardSteps current={step} />
        </div>

        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink">Create your profile</h1>
              <p className="text-sm text-muted-foreground">
                Your details stay on this device.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Adaeze Okafor"
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="business">Business name · Optional</Label>
              <Input
                id="business"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="A.O. Studio"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="currency">Currency</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="currency" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Used everywhere amounts are shown.
              </p>
            </div>
            <Button
              className="w-full"
              disabled={!name.trim()}
              onClick={() => setStep(1)}
            >
              Continue
            </Button>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink">Create a passcode</h1>
              <p className="text-sm text-muted-foreground">
                6 digits · unlocks this profile on this device.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label>Passcode</Label>
              <PasscodePad value={passcode} onChange={setPasscode} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label>Confirm passcode</Label>
              <PasscodePad value={confirmPasscode} onChange={setConfirmPasscode} />
              {confirmPasscode.length === 6 && !passcodesMatch && (
                <p className="text-xs text-danger">Passcodes don't match yet.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hint">Passcode hint · Optional</Label>
              <Input
                id="hint"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="my usual 4 digits + year"
              />
              <p className="text-xs text-muted-foreground">
                Shown only when you ask for it on the lock screen.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setStep(0)}>
                Back
              </Button>
              <Button className="flex-1" disabled={!passcodesMatch} onClick={startRecovery}>
                Create passcode
              </Button>
            </div>
          </div>
        )}

        {step === 2 && recoveryCode && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-ink">
                Save your recovery code
              </h1>
              <div className="flex items-start gap-2 rounded-md bg-action-tint p-3 text-xs font-medium text-action">
                <AppIcon name="circle-alert" className="mt-px" />
                <span>
                  The only way to recover this profile without your passcode. Keep it offline.
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 rounded-md bg-wash px-4 py-3">
              <code className="text-[13px] font-semibold tracking-wider text-ink">
                {recoveryCode}
              </code>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground"
                onClick={() => {
                  navigator.clipboard.writeText(recoveryCode);
                  toast.success("Recovery code copied");
                }}
              >
                <AppIcon name="copy" />
                <span className="sr-only">Copy recovery code</span>
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Shown once — stored only wrapped with your keys.
            </p>
            <label className="flex items-center gap-2 text-sm text-ink">
              <Checkbox checked={savedOffline} onCheckedChange={(v) => setSavedOffline(v === true)} />
              I've saved it offline
            </label>
            <Button className="w-full" disabled={!savedOffline} onClick={finish}>
              Finish setup
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

