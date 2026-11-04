import type { ReactNode } from "react";
import { AppIcon } from "./app-icon";
import { Logo } from "./logo";

export const CURRENCIES = [
  { value: "NGN", label: "₦  Nigerian Naira (NGN)" },
  { value: "USD", label: "$  US Dollar (USD)" },
  { value: "GBP", label: "£  British Pound (GBP)" },
  { value: "EUR", label: "€  Euro (EUR)" },
];


/** Logo above a centred card on wash (board rows 01/02). */
export function AuthLayout({ width, children }: { width: 400 | 480; children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 bg-wash px-4 pt-10 pb-10 md:pt-[72px]">
      <Logo />
      <div className="flex w-full flex-col gap-3.5 rounded-card border border-rule bg-paper p-6" style={{ maxWidth: width }}>
        {children}
      </div>
    </main>
  );
}

export function RevealToggle({ reveal, onToggle }: { reveal: boolean; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="mx-auto flex h-8 items-center gap-1.5 text-caption font-medium text-action hover:underline">
      <AppIcon name={reveal ? "eye-off" : "eye"} className="size-3.5" />
      {reveal ? "Hide passcode" : "Show passcode"}
    </button>
  );
}
