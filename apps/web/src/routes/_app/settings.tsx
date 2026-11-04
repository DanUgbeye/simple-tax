import { useEffect, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { getConfig, hasConfig } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { CURRENCIES } from "@/components/auth-layout";
import { CURRENCY_NAMES } from "@/components/detail";
import { FormDialog, FormField, SelectField, useMoney } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { PasscodePad } from "@/components/passcode-pad";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  changePasscode,
  deleteProfile,
  getAutoLockMinutes,
  getHint,
  listProfiles,
  regenerateRecoveryCode,
  revealRecoveryCode,
  setAutoLockMinutes,
  setHint,
  updateProfile,
} from "@/lib/auth";
import { useProfile, useRefreshProfile } from "@/lib/profile-context";
import { formatMoney } from "@simple-tax/core";

export const Route = createFileRoute("/_app/settings")({
  loader: async () => {
    const { years } = await api.call("listYears");
    const year = years[0]!;
    return { year, cfg: hasConfig(year) ? getConfig(year) : null };
  },
  component: SettingsPage,
});

type Modal = "profile" | "currency" | "passcode" | "hint" | "recovery" | "autolock" | "tax" | "delete" | null;
const LOCK_OPTIONS = [
  { value: "1", label: "After 1 minute" },
  { value: "5", label: "After 5 minutes" },
  { value: "10", label: "After 10 minutes" },
  { value: "30", label: "After 30 minutes" },
  { value: "0", label: "Never" },
];

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1 rounded-card border border-rule p-5">
      <div className="space-y-1 pb-2">
        <h2 className="text-intro font-semibold text-ink">{title}</h2>
        <p className="text-caption text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

function Setting({ label, value, action, disabledNote }: { label: string; value: ReactNode; action?: ReactNode; disabledNote?: string }) {
  return (
    <div className="flex items-center gap-3 border-t border-rule py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-body font-medium text-ink">{label}</p>
        <p className="text-caption text-muted-foreground">{value}</p>
        {disabledNote && <p className="text-caption text-warning">{disabledNote}</p>}
      </div>
      {action}
    </div>
  );
}

function Action({ children, onClick, disabled, danger }: { children: ReactNode; onClick?: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Button variant="ghost" className={danger ? "min-w-[72px] text-danger hover:bg-danger-tint hover:text-danger" : "min-w-[72px] text-action hover:bg-action-tint hover:text-action"} onClick={onClick} disabled={disabled}>
      {children}
    </Button>
  );
}

const NEEDS_BACKEND = "Arrives with the local data update.";

function SettingsPage() {
  const { year, cfg } = Route.useLoaderData();
  const profile = useProfile();
  const refresh = useRefreshProfile();
  const [modal, setModal] = useState<Modal>(null);
  const [hint, setHintState] = useState<string | null>(null);
  const [lockMinutes, setLockMinutes] = useState(10);
  useEffect(() => {
    if (!profile) return;
    setHintState(getHint(profile.id));
    setLockMinutes(getAutoLockMinutes(profile.id));
  }, [profile, modal]);

  if (!profile) return null;
  const close = () => setModal(null);
  const lockLabel = lockMinutes === 0 ? "Never" : `After ${lockMinutes} minute${lockMinutes === 1 ? "" : "s"} of inactivity`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Manage your profile, security and saved data." />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Section title="Profile" description={`Applies to ${profile.name} on this device.`}>
            <Setting label="Full name" value={profile.name} action={<Action onClick={() => setModal("profile")}>Edit</Action>} />
            <Setting label="Business name" value={profile.businessName ?? "Personal"} action={<Action onClick={() => setModal("profile")}>Edit</Action>} />
            <Setting
              label="Currency"
              value={`${profile.currency} · ${CURRENCY_NAMES[profile.currency] ?? profile.currency}`}
              action={<Action onClick={() => setModal("currency")}>Change</Action>}
            />
          </Section>
          <Section title="Security" description="Protect access to this profile.">
            <Setting label="Passcode" value="Six digits required" action={<Action onClick={() => setModal("passcode")}>Change</Action>} />
            <Setting label="Passcode hint" value={hint || "No hint set"} action={<Action onClick={() => setModal("hint")}>Edit</Action>} />
            <Setting label="Recovery code" value="Reveal after entering your passcode" action={<Action onClick={() => setModal("recovery")}>View</Action>} />
            <Setting label="Automatic locking" value={lockLabel} action={<Action onClick={() => setModal("autolock")}>Change</Action>} />
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <Section title="Backup & restore" description="Keep a copy of your records and receipts.">
            <Setting label="Create backup" value="Records, receipts, saved reports and settings" disabledNote={NEEDS_BACKEND} action={<Action disabled>Create</Action>} />
            <Setting label="Restore backup" value="Preview contents before replacing current data" disabledNote={NEEDS_BACKEND} action={<Action disabled>Select file</Action>} />
          </Section>
          <Section title="Tax settings" description="Review rules used for estimates.">
            <Setting label="Tax regime" value={cfg ? cfg.regime : `No tax bands for ${year}`} />
            <Setting
              label="Tax bands"
              value={cfg ? (cfg.verified ? `Verified${cfg.lastVerified ? ` · ${cfg.lastVerified}` : ""}` : "Not verified · verify against official guidance") : "Unavailable"}
              action={<Action onClick={() => setModal("tax")}>Review</Action>}
            />
          </Section>
          <Section title="Reset or remove profile" description="Both actions require confirmation.">
            <Setting label="Reset records" value="Erase records; keep profile identity and passcode" disabledNote={NEEDS_BACKEND} action={<Action danger disabled>Reset</Action>} />
            <Setting label="Delete profile" value="Remove identity, passcode and recovery access" action={<Action danger onClick={() => setModal("delete")}>Delete</Action>} />
          </Section>
        </div>
      </div>

      <p className="flex items-center gap-2 text-caption text-muted-foreground">
        <AppIcon name="hard-drive" />
        Nothing leaves this device unless you export or share a file.
      </p>

      <EditProfileDialog open={modal === "profile"} onClose={close} onSaved={refresh} />
      <CurrencyDialog open={modal === "currency"} onClose={close} onSaved={refresh} />
      <PasscodeDialog open={modal === "passcode"} onClose={close} />
      <HintDialog open={modal === "hint"} onClose={close} />
      <RecoveryDialog open={modal === "recovery"} onClose={close} />
      <AutoLockDialog open={modal === "autolock"} onClose={close} />
      <TaxDialog open={modal === "tax"} onClose={close} year={year} cfg={cfg} />
      <DeleteProfileDialog open={modal === "delete"} onClose={close} />
    </div>
  );
}

// ---- dialogs ----------------------------------------------------------------

function Footer({ onCancel, submit, disabled, danger, form }: { onCancel: () => void; submit: string; disabled?: boolean; danger?: boolean; form?: string }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" className="px-3" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" form={form} variant={danger ? "destructive" : "default"} className="px-3.5" disabled={disabled}>
        {submit}
      </Button>
    </div>
  );
}

function EditProfileDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const profile = useProfile();
  if (!profile) return null;
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title="Edit profile" subtitle="Settings › Profile · * Required" footer={<Footer onCancel={onClose} submit="Save profile" form="edit-profile" />}>
      <form
        id="edit-profile"
        key={String(open)}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          updateProfile(profile.id, { name: String(f.get("name")).trim(), businessName: String(f.get("business") ?? "").trim() || null });
          onSaved();
          onClose();
          toast.success("Profile updated");
        }}
      >
        <FormField label="Full name" required>
          <Input name="name" required defaultValue={profile.name} autoComplete="name" />
        </FormField>
        <FormField label="Business name" optional>
          <Input name="business" defaultValue={profile.businessName ?? ""} autoComplete="organization" />
        </FormField>
      </form>
    </FormDialog>
  );
}

function CurrencyDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const profile = useProfile();
  const [next, setNext] = useState("USD");
  useEffect(() => {
    if (open && profile) setNext(CURRENCIES.find((c) => c.value !== profile.currency)?.value ?? "USD");
  }, [open, profile]);
  if (!profile) return null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Change currency"
      subtitle={`Current currency · ${profile.currency}`}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={onClose}>
            Keep {profile.currency}
          </Button>
          <Button
            className="px-3.5"
            disabled={next === profile.currency}
            onClick={() => {
              updateProfile(profile.id, { currency: next });
              onSaved();
              onClose();
              toast.success(`Currency changed to ${next}`);
            }}
          >
            Change currency
          </Button>
        </div>
      }
    >
      <SelectField label="New display currency" value={next} onValueChange={setNext} options={CURRENCIES} />
      <p className="text-caption text-muted-foreground">
        Changes currency labels for this profile. Existing amounts won’t be converted. {formatMoney(60000000, profile.currency)} would display as {formatMoney(60000000, next)}.
      </p>
      <p className="text-caption text-warning">Choose only when existing records already use the intended currency.</p>
    </FormDialog>
  );
}

function PasscodeDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const [current, setCurrent] = useState("");
  const [next, setNextCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setCurrent("");
      setNextCode("");
      setConfirm("");
      setError(null);
    }
  }, [open]);
  if (!profile) return null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Change passcode"
      footer={<Footer onCancel={onClose} submit="Save" form="change-passcode" disabled={current.length < 6 || next.length < 6 || confirm.length < 6} />}
    >
      <form
        id="change-passcode"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (next !== confirm) return setError("New passcodes don’t match.");
          if (!changePasscode(profile.id, current, next)) return setError("Current passcode is incorrect.");
          onClose();
          toast.success("Passcode changed");
        }}
      >
        <p className="label-mono">Current passcode</p>
        <PasscodePad value={current} onChange={setCurrent} label="Current passcode" className="justify-start" />
        <p className="label-mono">New passcode</p>
        <PasscodePad value={next} onChange={setNextCode} label="New passcode" className="justify-start" />
        <p className="label-mono">Confirm passcode</p>
        <PasscodePad value={confirm} onChange={setConfirm} label="Confirm new passcode" className="justify-start" invalid={Boolean(error)} />
        {error && (
          <p className="text-caption text-danger" role="alert">
            {error}
          </p>
        )}
      </form>
    </FormDialog>
  );
}

function HintDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  if (!profile) return null;
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title="Edit passcode hint" subtitle="Visible from the lock screen on request" footer={<Footer onCancel={onClose} submit="Save hint" form="edit-hint" />}>
      <form
        id="edit-hint"
        key={String(open)}
        onSubmit={(e) => {
          e.preventDefault();
          setHint(profile.id, String(new FormData(e.currentTarget).get("hint") ?? ""));
          onClose();
          toast.success("Hint saved");
        }}
      >
        <FormField label="Hint" optional hint="Don’t include your passcode or recovery code.">
          <Input name="hint" defaultValue={getHint(profile.id) ?? ""} />
        </FormField>
      </form>
    </FormDialog>
  );
}

function RecoveryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const [stage, setStage] = useState<"check" | "show" | "replace" | "saved">("check");
  const [passcode, setPasscode] = useState("");
  const [code, setCode] = useState("");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setStage("check");
      setPasscode("");
      setCode("");
      setAck(false);
      setError(null);
    }
  }, [open]);
  if (!profile) return null;
  // A replaced code must be acknowledged before the dialog can close.
  const guardedClose = () => (stage === "saved" && !ack ? toast.warning("Save the replacement code first") : onClose());

  const codeBox = (
    <div className="flex items-center gap-2 rounded-md border border-rule bg-wash px-3 py-3">
      <code className="flex-1 text-center font-mono text-[15px] font-medium tracking-[1.5px] break-all text-ink">{code}</code>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Copy recovery code"
        onClick={() => navigator.clipboard?.writeText(code).then(() => toast.success("Recovery code copied"))}
      >
        <AppIcon name="copy" />
      </Button>
    </div>
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && guardedClose()}
      title={stage === "check" ? "Reveal recovery code" : stage === "replace" ? "Replace recovery code?" : stage === "saved" ? "Save replacement code" : "Recovery code"}
      subtitle={stage === "saved" ? "Previous code no longer works" : "Settings › Security"}
      footer={
        stage === "check" ? (
          <Footer onCancel={onClose} submit="Reveal code" form="reveal-code" disabled={passcode.length < 6} />
        ) : stage === "show" ? (
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="px-3" onClick={onClose}>
              Close
            </Button>
            <Button variant="outline" className="px-3" onClick={() => setStage("replace")}>
              Regenerate
            </Button>
          </div>
        ) : stage === "replace" ? (
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="px-3" onClick={() => setStage("show")}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="px-3.5"
              onClick={() => {
                const next = regenerateRecoveryCode(profile.id, passcode);
                if (!next) return toast.error("Couldn’t replace the code");
                setCode(next);
                setStage("saved");
              }}
            >
              Generate replacement
            </Button>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button className="px-3.5" disabled={!ack} onClick={onClose}>
              Finish
            </Button>
          </div>
        )
      }
    >
      {stage === "check" && (
        <form
          id="reveal-code"
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const c = revealRecoveryCode(profile.id, passcode);
            if (!c) {
              setError("Incorrect passcode.");
              setPasscode("");
              return;
            }
            setCode(c);
            setStage("show");
          }}
        >
          <p className="text-body text-muted-foreground">Anyone with this code can unlock your profile. Enter your passcode before revealing it.</p>
          <p className="label-mono">Current passcode</p>
          <PasscodePad value={passcode} onChange={setPasscode} invalid={Boolean(error)} label="Current passcode" className="justify-start" />
          {error && <p className="text-caption text-danger">{error}</p>}
        </form>
      )}
      {stage === "show" && (
        <>
          <p className="text-body text-muted-foreground">Anyone with this code can unlock your profile. Store it offline.</p>
          {codeBox}
          <p className="text-caption text-muted-foreground">Regenerating replaces the current code.</p>
        </>
      )}
      {stage === "replace" && (
        <div className="flex gap-2 rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning">
          <AppIcon name="triangle-alert" />
          Regeneration permanently invalidates the previous code. Save the replacement before leaving.
        </div>
      )}
      {stage === "saved" && (
        <>
          <p className="label-mono">New recovery code</p>
          {codeBox}
          <label className="flex h-10 items-center gap-2.5 text-control text-ink">
            <Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} />
            I saved the replacement offline
          </label>
        </>
      )}
    </FormDialog>
  );
}

function AutoLockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const refresh = useRefreshProfile();
  const [value, setValue] = useState("10");
  useEffect(() => {
    if (open && profile) setValue(String(getAutoLockMinutes(profile.id)));
  }, [open, profile]);
  if (!profile) return null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Automatic locking"
      subtitle="Settings › Security"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-3.5"
            onClick={() => {
              setAutoLockMinutes(profile.id, Number(value));
              refresh(); // restarts the idle timer with the new value
              onClose();
              toast.success("Lock settings saved");
            }}
          >
            Save lock settings
          </Button>
        </div>
      }
    >
      <p className="text-caption text-muted-foreground">SimpleTax always locks when the app is closed or reloaded.</p>
      <SelectField label="Lock after inactivity" value={value} onValueChange={setValue} options={LOCK_OPTIONS} />
    </FormDialog>
  );
}

function TaxDialog({ open, onClose, year, cfg }: { open: boolean; onClose: () => void; year: number; cfg: ReturnType<typeof getConfig> | null }) {
  const money = useMoney();
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Tax band verification"
      subtitle={`Settings › Tax · ${year}`}
      width={460}
      footer={
        <div className="flex justify-end">
          <Button variant="outline" className="px-3" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      {cfg ? (
        <>
          <div className={cfg.verified ? "rounded-md bg-action-tint px-3.5 py-2.5 text-caption text-action" : "rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning"}>
            {cfg.verified ? `Verified${cfg.lastVerified ? ` on ${cfg.lastVerified}` : ""}.` : "Not verified · Estimates need checking before filing."}
          </div>
          <p className="text-caption text-muted-foreground">{cfg.regime}</p>
          <div className="rounded-card border border-rule py-1">
            {cfg.bands.map((b) => (
              <div key={b.label} className="flex justify-between gap-3 border-b border-rule px-4 py-2 text-caption last:border-b-0">
                <span className="text-ink">{b.label}</span>
                <span className="text-muted-foreground tabular-nums">{(b.rate * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
          <p className="text-caption text-muted-foreground">
            Rent relief: {(cfg.rentRelief.rateOfAnnualRent * 100).toFixed(0)}% of annual rent, capped at {money(cfg.rentRelief.capKobo)}.
          </p>
          <p className="text-caption text-muted-foreground">
            Verification means you reviewed the year, regime and bands against official guidance. It does not mean SimpleTax filed or certified a return.
          </p>
          {!cfg.verified && <p className="text-caption text-warning">Marking bands as verified from here {NEEDS_BACKEND.toLowerCase()}</p>}
        </>
      ) : (
        <p className="text-body text-muted-foreground">No tax bands are configured for {year}, so no estimate is produced.</p>
      )}
    </FormDialog>
  );
}

function DeleteProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setTyped("");
      setPasscode("");
      setError(null);
    }
  }, [open]);
  if (!profile) return null;
  const others = typeof window === "undefined" ? [] : listProfiles().filter((p) => p.id !== profile.id);
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Delete profile?"
      subtitle={`Remove ${profile.name} from this device`}
      footer={<Footer onCancel={onClose} submit="Delete profile permanently" danger form="delete-profile" disabled={typed.trim() !== profile.name || passcode.length < 6} />}
    >
      <form
        id="delete-profile"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!deleteProfile(profile.id, passcode)) {
            setError("Incorrect passcode.");
            setPasscode("");
            return;
          }
          toast.success(`${profile.name} removed`);
          navigate({ to: others.length > 0 ? "/lock" : "/setup" });
        }}
      >
        <p className="text-body text-muted-foreground">
          Deletes profile identity, passcode and recovery access.{others.length > 0 ? ` ${others.map((p) => p.name).join(", ")} remain${others.length === 1 ? "s" : ""}.` : ""} Cannot undo.
        </p>
        <p className="text-caption text-warning">Records aren’t separated per profile yet, so they stay in this app’s data folder.</p>
        <FormField label="Type profile name" required>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={profile.name} autoComplete="off" />
        </FormField>
        <p className="label-mono">Current passcode</p>
        <PasscodePad value={passcode} onChange={setPasscode} invalid={Boolean(error)} label="Current passcode" className="justify-start" />
        {error && <p className="text-caption text-danger">{error}</p>}
      </form>
    </FormDialog>
  );
}
