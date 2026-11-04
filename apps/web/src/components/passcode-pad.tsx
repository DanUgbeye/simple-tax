import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { cn } from "@/lib/utils";

/**
 * PasscodePad — 6-digit OTP entry (D8). Digits render in clear: input-otp has
 * no mask prop; swap to masked rendering when the API work lands if wanted.
 */
export function PasscodePad({
  value,
  onChange,
  onComplete,
  invalid,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <InputOTP
      maxLength={6}
      value={value}
      onChange={onChange}
      onComplete={onComplete}
      autoFocus={autoFocus}
      aria-invalid={invalid || undefined}
      containerClassName={cn("justify-start gap-2", className)}
    >
      {[0, 1].map((group) => (
        <InputOTPGroup key={group} className="gap-2">
          {[0, 1, 2].map((i) => (
            <InputOTPSlot
              key={group * 3 + i}
              index={group * 3 + i}
              className="h-11 w-9 rounded-md border text-base shadow-none"
            />
          ))}
        </InputOTPGroup>
      ))}
    </InputOTP>
  );
}
