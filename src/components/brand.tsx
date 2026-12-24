import { cn } from "@/lib/utils";

/** A sheet folded into an O: the corner turns over to show the finished side. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-6", className)} aria-hidden>
      <path
        fill="var(--primary)"
        d="M7 3h12l9 9v13a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Zm9 7.5a6.5 6.5 0 1 0 6.5 6.5A6.5 6.5 0 0 0 16 10.500Z"
        fillRule="evenodd"
      />
      <path fill="var(--foreground)" d="M19 3l9 9h-6.500A2.500 2.500 0 0 1 19 9.500Z" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight",
        className,
      )}
    >
      <LogoMark />
      OrderFold
    </span>
  );
}
