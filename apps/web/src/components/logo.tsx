/** Logo (board component Y8usR): ink "S" mark + "SimpleTax." wordmark. */
export function LogoMark() {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-[7px] bg-ink text-[14px] font-bold text-paper" aria-hidden>
      S
    </span>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark />
      <span className="text-[15px] font-bold tracking-[-0.2px] text-ink">
        SimpleTax<span className="text-action">.</span>
      </span>
    </span>
  );
}
