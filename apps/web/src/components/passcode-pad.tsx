import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { cn } from "@/lib/utils";

/**
 * PasscodePad — 6 separate digit boxes (board "Passcode Pad"): 40px, 44px
 * on touch. Digits show as dots unless `reveal` is on.
 */
export function PasscodePad({
  value,
  onChange,
  onComplete,
  invalid,
  autoFocus,
  reveal,
  label = "Six-digit passcode",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
  reveal?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <InputOTP
      maxLength={6}
      value={value}
      onChange={(v) => onChange(v.replace(/\D/g, ""))}
      onComplete={onComplete}
      autoFocus={autoFocus}
      inputMode="numeric"
      pattern="^[0-9]*$"
      aria-label={label}
      aria-invalid={invalid || undefined}
      containerClassName={cn("justify-center", className)}
    >
      <InputOTPGroup className="gap-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <InputOTPSlot
            key={i}
            index={i}
            mask={!reveal}
            aria-invalid={invalid || undefined}
            className="size-10 rounded-md border border-rule bg-paper text-control font-medium text-ink shadow-none first:rounded-md last:rounded-md pointer-coarse:size-11"
          />
        ))}
      </InputOTPGroup>
    </InputOTP>
  );
}
