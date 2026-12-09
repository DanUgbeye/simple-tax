import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { Profile } from "@simple-tax/core";
import { Button } from "@/components/ui/button";
import { listProfiles, lock } from "@/lib/auth";
import { errorMessage } from "@/lib/format";
import { useProfile } from "@/lib/profile-context";
import { AppIcon } from "./app-icon";
import { FormDialog } from "./kit";
import { AddProfileRow, ProfileRow } from "./profile-row";

/**
 * Switch profile (board row 03 "Switch profile"): every profile on this
 * device, the current one tagged. Picking another locks this one and opens
 * that profile's passcode screen; "Add a profile" locks and starts setup.
 */
export function SwitchProfileDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const current = useProfile();
  const [profiles, setProfiles] = useState<Profile[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setError(null);
    listProfiles().then(setProfiles, (err) => setError(errorMessage(err)));
  }, [open]);

  const leave = async (to: { to: "/lock"; search: { profile: string } } | { to: "/setup" }) => {
    onOpenChange(false);
    await lock();
    await navigate(to);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Switch profile"
      subtitle="Choose who’s using SimpleTax. This profile locks when you switch."
      footer={
        <div className="flex justify-end border-t border-rule pt-3">
          <Button variant="outline" className="w-full px-3 sm:w-auto" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      }
    >
      {error ? (
        <p className="text-caption text-danger" role="alert">
          {error}
        </p>
      ) : (
        <div className="overflow-hidden rounded-card border border-rule">
          {profiles === null ? (
            <div className="h-28 animate-pulse bg-wash" aria-label="Loading profiles" />
          ) : (
            profiles.map((p) => (
              <ProfileRow key={p.id} profile={p} current={p.id === current?.id} onSelect={() => void leave({ to: "/lock", search: { profile: p.id } })} />
            ))
          )}
          <AddProfileRow onSelect={() => void leave({ to: "/setup" })} />
        </div>
      )}
      <p className="flex gap-2 rounded-md bg-wash px-3 py-2 text-caption text-muted-foreground">
        <AppIcon name="shield-check" className="mt-px size-3.5" />
        Each profile’s records stay encrypted under its own passcode; profiles never see each other’s data.
      </p>
    </FormDialog>
  );
}
