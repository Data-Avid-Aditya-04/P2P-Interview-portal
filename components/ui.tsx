export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-paper-white border border-rule rounded-md p-4 sm:p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="font-[family-name:var(--font-display)] font-bold text-[15px] mb-3">
      {children}
    </h3>
  );
}

export function EmptyState({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <div className="text-center py-12 px-5 text-ink-faint">
      <div className="font-[family-name:var(--font-display)] font-bold text-base text-ink mb-1.5">
        {title}
      </div>
      <div className="font-[family-name:var(--font-body)] text-sm max-w-[340px] mx-auto">
        {body}
      </div>
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  wide,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  wide?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded px-5 py-2.5 font-[family-name:var(--font-display)] font-bold text-sm transition-colors ${
        wide ? "w-full" : ""
      } ${
        disabled
          ? "bg-border-soft text-ink-faint cursor-default"
          : "bg-pen-green text-paper hover:bg-pen-green-soft cursor-pointer"
      }`}
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  onClick,
  color = "green",
  size = "md",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  color?: "green" | "rust" | "gray";
  size?: "sm" | "md";
}) {
  const colorClass =
    color === "rust"
      ? "border-pen-rust text-pen-rust"
      : color === "gray"
        ? "border-border text-ink-soft"
        : "border-pen-green text-pen-green";
  const sizeClass = size === "sm" ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-sm";
  return (
    <button
      onClick={onClick}
      className={`rounded border ${colorClass} ${sizeClass} font-[family-name:var(--font-display)] font-semibold hover:opacity-70 transition-opacity`}
    >
      {children}
    </button>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss: () => void;
}) {
  return (
    <div className="bg-pen-rust-bg border border-pen-rust text-pen-rust-deep rounded px-3.5 py-2.5 mb-4 text-sm font-[family-name:var(--font-body)] flex items-start justify-between gap-3">
      <span>{message}</span>
      <button
        onClick={onDismiss}
        className="font-bold shrink-0 hover:opacity-70"
        aria-label="Dismiss error"
      >
        ✕
      </button>
    </div>
  );
}

export function scoreBandColor(total: number): string {
  if (total >= 30) return "var(--pen-green)";
  if (total >= 23) return "var(--pen-green-soft)";
  if (total >= 16) return "var(--pen-rust)";
  return "var(--pen-rust-deep)";
}

export function scoreBandLabel(total: number): string {
  if (total >= 30) return "Interview ready";
  if (total >= 23) return "Solid";
  if (total >= 16) return "Developing";
  return "Early stage";
}
