import { Fragment, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppIcon } from "@/components/app-icon";
import { FormField, SelectField } from "@/components/kit";
import { AuthLayout, CURRENCIES, RevealToggle } from "@/components/auth-layout";
import { PasscodePad } from "@/components/passcode-pad";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { createProfile, generateRecoveryCode } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/setup")({ component: Setup });


const STEPS = ["Profile", "Passcode", "Confirm", "Recovery"];


function Steps({ current }: { current: number }) {
  return (
    <ol className="flex items-center justify-center gap-2" aria-label={`Step ${current + 1} of ${STEPS.length}`}>
      {STEPS.map((label, i) => (
        <Fragment key={label}>
          {i > 0 && <span className="h-px w-4 bg-rule md:w-6" aria-hidden />}
          <li className="flex items-center gap-2" aria-current={i === current ? "step" : undefined}>
            <span
              className={cn(
                "flex size-5 items-center justify-center rounded-full text-caption font-medium",
                i === current ? "bg-action text-paper" : i < current ? "bg-action-tint text-action" : "border border-rule text-muted-foreground",
              )}
            >
              {i < current ? <AppIcon name="check" className="size-3" /> : i + 1}
            </span>
            <span className={cn("hidden text-caption md:inline", i === current ? "font-medium text-ink" : "text-muted-foreground")}>{label}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

function Heading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="space-y-1 text-center">
      <h1 className="text-title font-semibold tracking-[-0.5px] text-ink">{title}</h1>
      <p className="text-caption text-muted-foreground">{sub}</p>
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
  const [confirm, setConfirm] = useState("");
  const [mismatch, setMismatch] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [hint, setHint] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [saved, setSaved] = useState(false);

  // Generated on the client so it can be shown before the profile exists.
  useEffect(() => setRecoveryCode(generateRecoveryCode()), []);

  const [busy, setBusy] = useState(false);

  async function finish() {
    setBusy(true);
    try {
      await createProfile({ name: name.trim(), businessName: businessName.trim() || undefined, currency, passcode, hint: hint.trim() || undefined, recoveryCode });
      toast.success(`Welcome, ${name.trim().split(" ")[0]}`);
      await navigate({ to: "/" });
    } catch (err) {
      toast.error("Couldn’t create the profile", { description: errorMessage(err) });
      setBusy(false);
    }
  }

  return (
    <AuthLayout width={480}>
      <Steps current={step} />

      {step === 0 && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) setStep(1);
          }}
        >
          <Heading title="Create your profile" sub="Your details stay on this device." />
          <FormField label="Full name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="Adaeze Okafor" autoComplete="name" />
          </FormField>
          <FormField label="Business name" optional>
            <Input value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="A.O. Studio" autoComplete="organization" />
          </FormField>
          <div className="flex flex-col gap-1.5">
            <SelectField label="Currency" value={currency} onValueChange={setCurrency} options={CURRENCIES} />
            <p className="text-caption text-muted-foreground">Used everywhere amounts are shown.</p>
          </div>
          <Button type="submit" className="mt-2.5 w-full" disabled={!name.trim()}>
            Continue
          </Button>
        </form>
      )}

      {step === 1 && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (passcode.length === 6) setStep(2);
          }}
        >
          <Heading title="Create a passcode" sub="6 digits · unlocks this profile on this device." />
          <p className="label-mono">Passcode</p>
          <PasscodePad value={passcode} onChange={setPasscode} autoFocus reveal={reveal} onComplete={() => setStep(2)} />
          <RevealToggle reveal={reveal} onToggle={() => setReveal(!reveal)} />
          <div className="mt-2.5 flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(0)}>
              Back
            </Button>
            <Button type="submit" className="flex-1" disabled={passcode.length !== 6}>
              Continue
            </Button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirm !== passcode) {
              setMismatch(true);
              setConfirm("");
              return;
            }
            setMismatch(false);
            setStep(3);
          }}
        >
          <Heading title="Confirm your passcode" sub="Enter it once more to confirm." />
          <p className="label-mono">Confirm passcode</p>
          <PasscodePad
            value={confirm}
            onChange={(v) => {
              setConfirm(v);
              if (v.length > 0) setMismatch(false);
            }}
            autoFocus
            reveal={reveal}
            invalid={mismatch}
            label="Confirm six-digit passcode"
          />
          {mismatch && (
            <p className="text-center text-caption text-danger" role="alert">
              Passcodes don’t match. Enter the same six digits again.
            </p>
          )}
          <RevealToggle reveal={reveal} onToggle={() => setReveal(!reveal)} />
          <div className="mt-2.5 flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirm("");
                setMismatch(false);
                setStep(1);
              }}
            >
              Back
            </Button>
            <Button type="submit" className="flex-1" disabled={confirm.length !== 6}>
              Confirm passcode
            </Button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (saved && !busy) void finish();
          }}
        >
          <Heading title="Save your recovery code" sub="The only way back in without your passcode." />
          <div className="flex gap-2 rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning">
            <AppIcon name="triangle-alert" />
            Save offline. Reveal again only after entering your passcode.
          </div>
          <div className="flex items-center gap-2 rounded-md border border-rule bg-wash px-3 py-3">
            <code className="flex-1 text-center font-mono text-[15px] font-medium tracking-[1.5px] text-ink break-all">{recoveryCode}</code>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Copy recovery code"
              onClick={() => {
                navigator.clipboard?.writeText(recoveryCode).then(
                  () => toast.success("Recovery code copied"),
                  () => toast.error("Couldn’t copy — write it down instead"),
                );
              }}
            >
              <AppIcon name="copy" />
            </Button>
          </div>
          <FormField label="Hint" optional hint="Shown only when you ask for it on the lock screen.">
            <Input value={hint} onChange={(e) => setHint(e.target.value)} placeholder="my usual 4 digits + year" />
          </FormField>
          <label className="flex min-h-10 items-center gap-2.5 text-control text-ink">
            <Checkbox checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
            I’ve saved it offline
          </label>
          <div className="mt-2.5 flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button type="submit" className="flex-1" disabled={!saved || busy}>
              {busy ? "Securing your profile…" : "Finish setup"}
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}

