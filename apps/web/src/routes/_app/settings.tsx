import { useEffect, useRef, useState, type ReactNode } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { formatMoney, getConfig, hasConfig } from "@simple-tax/core";
import { ApiError } from "@simple-tax/registry";
import { toast } from "sonner";
import { api, backupUrl } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { CURRENCIES } from "@/components/auth-layout";
import { CURRENCY_NAMES } from "@/components/detail";
import { FormDialog, FormField, SelectField, formatBytes, useMoney } from "@/components/kit";
import { PageHeader } from "@/components/page-header";
import { PasscodePad } from "@/components/passcode-pad";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { getHint, listProfiles } from "@/lib/auth";
import { errorMessage, localDateTime, longDate } from "@/lib/format";
import { useProfile, useRefreshProfile } from "@/lib/profile-context";
import { setSession } from "@/lib/session";
import { resolveYear } from "@/lib/year";

export const Route = createFileRoute("/_app/settings")({
  loader: async () => {
    const { years } = await api.call("listYears");
    const year = resolveYear(undefined, years);
    const [summary, storage] = await Promise.all([api.call("getSummary", { params: { year } }), api.call("storageUsage")]);
    return { year, cfg: hasConfig(year) ? getConfig(year) : null, reviewedAt: summary.taxReviewedAt, storage };
  },
  component: SettingsPage,
});

type Modal = "profile" | "currency" | "passcode" | "hint" | "recovery" | "autolock" | "tax" | "restore" | "reset" | "delete" | null;
const LOCK_OPTIONS = [
  { value: "1", label: "After 1 minute" },
  { value: "5", label: "After 5 minutes" },
  { value: "10", label: "After 10 minutes" },
  { value: "30", label: "After 30 minutes" },
  { value: "0", label: "Never" },
];

/** A wrong passcode is 403 with the attempts left; turn that into one line. */
function passcodeError(err: unknown) {
  if (err instanceof ApiError && err.status === 403) {
    const wait = Number(err.body.retryAfterMs ?? 0);
    if (wait > 0) return `Too many attempts. Try again in ${Math.ceil(wait / 1000)}s.`;
    const left = Number(err.body.attemptsLeft ?? 0);
    return `${err.message}${left ? ` ${left} ${left === 1 ? "attempt" : "attempts"} left.` : ""}`;
  }
  return errorMessage(err);
}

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

function Setting({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-rule py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-body font-medium text-ink">{label}</p>
        <p className="text-caption text-muted-foreground">{value}</p>
      </div>
      {action}
    </div>
  );
}

function Action({ children, onClick, danger, href }: { children: ReactNode; onClick?: () => void; danger?: boolean; href?: string }) {
  const cls = danger ? "min-w-[72px] text-danger hover:bg-danger-tint hover:text-danger" : "min-w-[72px] text-action hover:bg-action-tint hover:text-action";
  return href ? (
    <Button variant="ghost" className={cls} asChild>
      <a href={href} download>
        {children}
      </a>
    </Button>
  ) : (
    <Button variant="ghost" className={cls} onClick={onClick}>
      {children}
    </Button>
  );
}

function SettingsPage() {
  const { year, cfg, reviewedAt, storage } = Route.useLoaderData();
  const profile = useProfile();
  const [modal, setModal] = useState<Modal>(null);
  const [hint, setHintState] = useState<string | null>(null);
  useEffect(() => {
    if (profile) void getHint(profile.id).then(setHintState);
  }, [profile, modal]);

  if (!profile) return null;
  const close = () => setModal(null);
  const lock = profile.autoLockMinutes;
  const lockLabel = lock === 0 ? "Never" : `After ${lock} minute${lock === 1 ? "" : "s"} of inactivity`;
  const bandsStatus = !cfg ? "Unavailable" : cfg.verified ? `Verified${cfg.lastVerified ? ` · ${cfg.lastVerified}` : ""}` : reviewedAt ? `Reviewed by you · ${longDate(reviewedAt.slice(0, 10))}` : "Not verified · verify against official guidance";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Manage your profile, security and saved data." />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Section title="Profile" description={`Applies to ${profile.name} on this device.`}>
            <Setting label="Full name" value={profile.name} action={<Action onClick={() => setModal("profile")}>Edit</Action>} />
            <Setting label="Business name" value={profile.businessName || "Personal"} action={<Action onClick={() => setModal("profile")}>Edit</Action>} />
            <Setting label="Currency" value={`${profile.currency} · ${CURRENCY_NAMES[profile.currency] ?? profile.currency}`} action={<Action onClick={() => setModal("currency")}>Change</Action>} />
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
            <Setting label="Create backup" value="Records, receipts, reliefs and settings · encrypted; opens with this profile’s passcode or recovery code" action={<Action href={backupUrl()}>Create</Action>} />
            <Setting label="Restore backup" value="Preview contents before replacing current data" action={<Action onClick={() => setModal("restore")}>Select file</Action>} />
            <Setting label="Storage used" value={`${formatBytes(storage.bytes)} of receipts · ${storage.records} records on this device`} />
          </Section>
          <Section title="Tax settings" description="Review rules used for estimates.">
            <Setting label="Tax regime" value={cfg ? cfg.regime : `No tax bands for ${year}`} />
            <Setting label="Tax bands" value={bandsStatus} action={<Action onClick={() => setModal("tax")}>Review</Action>} />
          </Section>
          <Section title="Reset or remove profile" description="Both actions require confirmation.">
            <Setting label="Reset records" value="Erase records; keep profile identity and passcode" action={<Action danger onClick={() => setModal("reset")}>Reset</Action>} />
            <Setting label="Delete profile" value="Remove identity, passcode and all profile data" action={<Action danger onClick={() => setModal("delete")}>Delete</Action>} />
          </Section>
        </div>
      </div>

      <p className="flex items-center gap-2 text-caption text-muted-foreground">
        <AppIcon name="hard-drive" />
        Nothing leaves this device unless you export or share a file.
      </p>

      <EditProfileDialog open={modal === "profile"} onClose={close} />
      <CurrencyDialog open={modal === "currency"} onClose={close} />
      <PasscodeDialog open={modal === "passcode"} onClose={close} />
      <HintDialog open={modal === "hint"} onClose={close} current={hint} />
      <RecoveryDialog open={modal === "recovery"} onClose={close} />
      <AutoLockDialog open={modal === "autolock"} onClose={close} />
      <TaxDialog open={modal === "tax"} onClose={close} year={year} cfg={cfg} reviewedAt={reviewedAt} />
      <RestoreDialog open={modal === "restore"} onClose={close} />
      <ResetDialog open={modal === "reset"} onClose={close} />
      <DeleteProfileDialog open={modal === "delete"} onClose={close} />
    </div>
  );
}

// ---- dialogs ----------------------------------------------------------------

function Footer({ onCancel, submit, disabled, danger, form, busy }: { onCancel: () => void; submit: string; disabled?: boolean; danger?: boolean; form?: string; busy?: boolean }) {
  return (
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" className="px-3" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="submit" form={form} variant={danger ? "destructive" : "default"} className="px-3.5" disabled={disabled || busy}>
        {busy ? "Working…" : submit}
      </Button>
    </div>
  );
}

type ProfileChanges = {
  name?: string;
  businessName?: string | null;
  currency?: "NGN" | "USD" | "GBP" | "EUR";
  hint?: string | null;
  autoLockMinutes?: 0 | 1 | 5 | 10 | 30;
};

/** Saves profile fields through the API and refreshes the shell. */
function useSaveProfile() {
  const refresh = useRefreshProfile();
  return async (body: ProfileChanges, message: string) => {
    try {
      await api.call("updateProfile", { body });
      await refresh();
      toast.success(message);
      return true;
    } catch (err) {
      toast.error("Couldn’t save", { description: errorMessage(err) });
      return false;
    }
  };
}

function EditProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const save = useSaveProfile();
  if (!profile) return null;
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title="Edit profile" subtitle="Settings › Profile · * Required" footer={<Footer onCancel={onClose} submit="Save profile" form="edit-profile" />}>
      <form
        id="edit-profile"
        key={String(open)}
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (await save({ name: String(f.get("name")).trim(), businessName: String(f.get("business") ?? "").trim() || null }, "Profile updated")) onClose();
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

function CurrencyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const save = useSaveProfile();
  const router = useRouter();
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
            onClick={async () => {
              if (await save({ currency: next as ProfileChanges["currency"] }, `Currency changed to ${next}`)) {
                await router.invalidate();
                onClose();
              }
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
  const [current, setCurrent] = useState("");
  const [next, setNextCode] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setCurrent("");
      setNextCode("");
      setConfirm("");
      setError(null);
    }
  }, [open]);
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Change passcode"
      footer={<Footer onCancel={onClose} submit="Save" form="change-passcode" busy={busy} disabled={current.length < 6 || next.length < 6 || confirm.length < 6} />}
    >
      <form
        id="change-passcode"
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (next !== confirm) return setError("New passcodes don’t match.");
          setBusy(true);
          try {
            await api.call("changePasscode", { body: { current, next } });
            onClose();
            toast.success("Passcode changed", { description: "Other signed-in windows were locked." });
          } catch (err) {
            setError(passcodeError(err));
            setCurrent("");
          } finally {
            setBusy(false);
          }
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

function HintDialog({ open, onClose, current }: { open: boolean; onClose: () => void; current: string | null }) {
  const save = useSaveProfile();
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title="Edit passcode hint" subtitle="Visible from the lock screen on request" footer={<Footer onCancel={onClose} submit="Save hint" form="edit-hint" />}>
      <form
        id="edit-hint"
        key={String(open)}
        onSubmit={async (e) => {
          e.preventDefault();
          const hint = String(new FormData(e.currentTarget).get("hint") ?? "").trim();
          if (await save({ hint: hint || null }, hint ? "Hint saved" : "Hint removed")) onClose();
        }}
      >
        <FormField label="Hint" optional hint="Don’t include your passcode or recovery code.">
          <Input name="hint" defaultValue={current ?? ""} maxLength={120} />
        </FormField>
      </form>
    </FormDialog>
  );
}

function RecoveryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stage, setStage] = useState<"check" | "show" | "replace" | "saved">("check");
  const [passcode, setPasscode] = useState("");
  const [code, setCode] = useState("");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setStage("check");
      setPasscode("");
      setCode("");
      setAck(false);
      setError(null);
    }
  }, [open]);
  // A replaced code must be acknowledged before the dialog can close.
  const guardedClose = () => (stage === "saved" && !ack ? toast.warning("Save the replacement code first") : onClose());

  const codeBox = (
    <div className="flex items-center gap-2 rounded-md border border-rule bg-wash px-3 py-3">
      <code className="flex-1 text-center font-mono text-[15px] font-medium tracking-[1.5px] break-all text-ink">{code}</code>
      <Button variant="ghost" size="icon" aria-label="Copy recovery code" onClick={() => navigator.clipboard?.writeText(code).then(() => toast.success("Recovery code copied"))}>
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
          <Footer onCancel={onClose} submit="Reveal code" form="reveal-code" busy={busy} disabled={passcode.length < 6} />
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
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  setCode((await api.call("regenerateRecoveryCode", { body: { passcode } })).recoveryCode);
                  setStage("saved");
                } catch (err) {
                  toast.error("Couldn’t replace the code", { description: passcodeError(err) });
                } finally {
                  setBusy(false);
                }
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
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              setCode((await api.call("revealRecoveryCode", { body: { passcode } })).recoveryCode);
              setStage("show");
            } catch (err) {
              setError(passcodeError(err));
              setPasscode("");
            } finally {
              setBusy(false);
            }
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
  const save = useSaveProfile();
  const [value, setValue] = useState("10");
  useEffect(() => {
    if (open && profile) setValue(String(profile.autoLockMinutes));
  }, [open, profile]);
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
          <Button className="px-3.5" onClick={async () => (await save({ autoLockMinutes: Number(value) as ProfileChanges["autoLockMinutes"] }, "Lock settings saved")) && onClose()}>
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

function TaxDialog({ open, onClose, year, cfg, reviewedAt }: { open: boolean; onClose: () => void; year: number; cfg: ReturnType<typeof getConfig> | null; reviewedAt: string | null }) {
  const money = useMoney();
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setChecked(false);
  }, [open]);
  const save = async (reviewed: boolean) => {
    setBusy(true);
    try {
      await api.call("saveTaxReview", { params: { year }, body: { reviewed } });
      await router.invalidate();
      toast.success(reviewed ? `Bands for ${year} marked as reviewed` : "Review cleared");
      onClose();
    } catch (err) {
      toast.error("Couldn’t save", { description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };
  const needsReview = cfg && !cfg.verified;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Tax band verification"
      subtitle={`Settings › Tax · ${year}`}
      width={460}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={onClose}>
            {needsReview && !reviewedAt ? "Cancel" : "Close"}
          </Button>
          {needsReview && !reviewedAt && (
            <Button className="px-3.5" disabled={!checked || busy} onClick={() => save(true)}>
              Confirm reviewed bands
            </Button>
          )}
          {needsReview && reviewedAt && (
            <Button variant="outline" className="px-3" disabled={busy} onClick={() => save(false)}>
              Clear my review
            </Button>
          )}
        </div>
      }
    >
      {cfg ? (
        <>
          <div className={cfg.verified || reviewedAt ? "rounded-md bg-action-tint px-3.5 py-2.5 text-caption text-action" : "rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning"}>
            {cfg.verified
              ? `Verified${cfg.lastVerified ? ` on ${cfg.lastVerified}` : ""}.`
              : reviewedAt
                ? `You confirmed these bands on ${longDate(reviewedAt.slice(0, 10))}.`
                : "Not verified · Estimates need checking before filing."}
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
          {needsReview && !reviewedAt && (
            <label className="flex h-10 items-center gap-2.5 text-control text-ink">
              <Checkbox checked={checked} onCheckedChange={(v) => setChecked(v === true)} />I checked official guidance
            </label>
          )}
        </>
      ) : (
        <p className="text-body text-muted-foreground">No tax bands are configured for {year}, so no estimate is produced.</p>
      )}
    </FormDialog>
  );
}

type Preview = { createdAt: string; profileName: string; years: number[]; counts: { income: number; expenses: number; salary: number; reliefs: number; receipts: number } };

function RestoreDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  /** Another profile's backup: its passcode or recovery code, needed to open it. */
  const [needsSecret, setNeedsSecret] = useState(false);
  const [secret, setSecret] = useState("");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setFile(null);
      setPreview(null);
      setNeedsSecret(false);
      setSecret("");
      setPasscode("");
      setError(null);
    }
  }, [open]);

  async function openBackup(f: File, withSecret?: string) {
    setError(null);
    setBusy(true);
    try {
      setPreview(await api.call("previewBackup", { fields: (withSecret ? { secret: withSecret } : {}) as never, files: [f] }));
    } catch (err) {
      if (err instanceof ApiError && err.body.code === "needs-secret") {
        setNeedsSecret(true);
        if (withSecret) setError(err.message);
      } else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={preview ? "Replace current data?" : "Restore backup"}
      subtitle="Settings › Backup & restore"
      footer={
        preview ? (
          <Footer onCancel={onClose} submit="Restore backup" danger form="restore-backup" busy={busy} disabled={passcode.length < 6} />
        ) : (
          <div className="flex justify-end">
            <Button variant="outline" className="px-3" onClick={onClose}>
              Cancel
            </Button>
          </div>
        )
      }
    >
      <input
        ref={input}
        type="file"
        accept=".simpletax,application/octet-stream,application/json"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setFile(f);
          setNeedsSecret(false);
          setSecret("");
          await openBackup(f);
        }}
      />
      {!preview ? (
        <>
          <div className="flex flex-col items-center gap-2 rounded-card border border-rule bg-wash p-5 text-center">
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className="flex h-11 items-center gap-1.5 text-control font-medium text-action disabled:opacity-50">
              <AppIcon name="upload" />
              {busy ? "Reading backup…" : "Choose backup file"}
            </button>
            <p className="text-caption text-muted-foreground">{file ? file.name : "A .simpletax backup file"}</p>
          </div>
          {needsSecret && file && (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (secret.trim()) void openBackup(file, secret.trim());
              }}
            >
              <p className="text-body text-muted-foreground">This backup was made by another profile. Enter the passcode or recovery code that profile had when the backup was made.</p>
              <FormField label="Passcode or recovery code" required>
                <Input value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" className="font-mono" placeholder="123456 or 7K2QW-9XM4T-…" />
              </FormField>
              <Button type="submit" disabled={busy || !secret.trim()}>
                {busy ? "Opening…" : "Open backup"}
              </Button>
            </form>
          )}
          {error && (
            <p className="text-caption text-danger" role="alert">
              {error}
            </p>
          )}
        </>
      ) : (
        <form
          id="restore-backup"
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!file) return;
            setBusy(true);
            try {
              await api.call("restoreBackup", { fields: { passcode, ...(needsSecret ? { secret: secret.trim() } : {}) } as never, files: [file] });
              await router.invalidate();
              toast.success("Backup restored", { description: `From ${longDate(preview.createdAt.slice(0, 10))}` });
              onClose();
            } catch (err) {
              setError(passcodeError(err));
              setPasscode("");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="rounded-card border border-rule">
            {[
              ["Backup of", preview.profileName],
              ["Created", localDateTime(preview.createdAt)],
              ["Years", preview.years.join(", ") || "—"],
              ["Payouts", String(preview.counts.income)],
              ["Expenses", String(preview.counts.expenses)],
              ["Payslips", String(preview.counts.salary)],
              ["Reliefs", String(preview.counts.reliefs)],
              ["Receipts", String(preview.counts.receipts)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-rule px-4 py-2 text-caption last:border-b-0">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium text-ink">{v}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning">
            <AppIcon name="triangle-alert" />
            Every current record and receipt in this profile is replaced. If anything fails, your current data is kept.
          </div>
          <p className="label-mono">Enter this profile’s passcode to confirm</p>
          <PasscodePad value={passcode} onChange={setPasscode} invalid={Boolean(error)} label="Current passcode" className="justify-start" />
          {error && <p className="text-caption text-danger">{error}</p>}
        </form>
      )}
    </FormDialog>
  );
}

function ResetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setPasscode("");
      setError(null);
    }
  }, [open]);
  return (
    <FormDialog open={open} onOpenChange={(o) => !o && onClose()} title="Reset profile?" footer={<Footer onCancel={onClose} submit="Erase everything" danger form="reset-records" busy={busy} disabled={passcode.length < 6} />}>
      <form
        id="reset-records"
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.call("resetRecords", { body: { passcode } });
            await router.invalidate();
            toast.success("Records erased", { description: "Your profile and passcode are unchanged." });
            onClose();
          } catch (err) {
            setError(passcodeError(err));
            setPasscode("");
          } finally {
            setBusy(false);
          }
        }}
      >
        <p className="text-body text-muted-foreground">Erases records, receipts and exports for this profile. Profile identity and passcode remain. Create a backup first. Cannot undo.</p>
        <Button variant="outline" asChild>
          <a href={backupUrl()} download>
            <AppIcon name="download" />
            Create backup first
          </a>
        </Button>
        <p className="label-mono">Enter passcode to confirm</p>
        <PasscodePad value={passcode} onChange={setPasscode} invalid={Boolean(error)} label="Current passcode" className="justify-start" />
        {error && <p className="text-caption text-danger">{error}</p>}
      </form>
    </FormDialog>
  );
}

function DeleteProfileDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const profile = useProfile();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [others, setOthers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open || !profile) return;
    setTyped("");
    setPasscode("");
    setError(null);
    void listProfiles().then((list) => setOthers(list.filter((p) => p.id !== profile.id).map((p) => p.name)));
  }, [open, profile]);
  if (!profile) return null;
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Delete profile?"
      subtitle={`Remove ${profile.name} from this device`}
      footer={<Footer onCancel={onClose} submit="Delete profile permanently" danger form="delete-profile" busy={busy} disabled={typed.trim() !== profile.name || passcode.length < 6} />}
    >
      <form
        id="delete-profile"
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api.call("deleteProfile", { body: { passcode, name: typed.trim() } });
            setSession(null, null);
            toast.success(`${profile.name} removed`);
            await navigate({ to: others.length > 0 ? "/lock" : "/setup" });
          } catch (err) {
            setError(passcodeError(err));
            setPasscode("");
            setBusy(false);
          }
        }}
      >
        <p className="text-body text-muted-foreground">
          Deletes profile identity, passcode, recovery access and every record.{others.length > 0 ? ` ${others.join(", ")} remain${others.length === 1 ? "s" : ""}.` : ""} Cannot undo.
        </p>
        <Button variant="outline" asChild>
          <a href={backupUrl()} download>
            <AppIcon name="download" />
            Create backup first
          </a>
        </Button>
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
