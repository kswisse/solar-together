import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { AlertCircle, Info, Leaf, ShieldAlert } from "lucide-react";

import { GROUP_STATUS_LABEL, GROUP_STATUS_TONE } from "@/lib/format";
import type { GroupStatus } from "@/lib/types";

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(" ");
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "solar" | "danger";
type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 disabled:bg-brand-700/50",
  secondary:
    "border border-line-strong bg-white text-ink hover:border-brand-600 hover:bg-brand-50 disabled:text-muted",
  ghost: "text-brand-800 hover:bg-brand-50",
  solar: "bg-solar-500 text-brand-950 hover:bg-solar-400 disabled:bg-solar-500/60",
  danger: "bg-danger text-white hover:bg-danger/90 disabled:bg-danger/50",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-[15px]",
};

export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string,
): string {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150",
    "disabled:cursor-not-allowed disabled:opacity-70",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button className={buttonClass(variant, size, className)} {...props}>
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("rounded-[var(--radius-card)] border border-line bg-surface", className)}>
      {children}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-ink">
        {label}
        {required ? <span className="ml-0.5 text-danger">*</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="text-xs leading-relaxed text-muted">{hint}</p> : null}
      {error ? <p className="text-xs font-medium text-danger">{error}</p> : null}
    </div>
  );
}

const CONTROL =
  "w-full rounded-md border border-line-strong bg-white text-sm text-ink placeholder:text-muted transition-colors hover:border-line-strong focus:border-brand-600 disabled:bg-canvas";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, "h-10 px-3", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, "min-h-24 px-3 py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(CONTROL, "h-10 appearance-none px-3 pr-8", className)} {...props}>
      {children}
    </select>
  );
}

type Tone = "brand" | "solar" | "neutral" | "danger" | "info" | "success" | "warning";

const TONES: Record<Tone, string> = {
  brand: "border-brand-200 bg-brand-50 text-brand-800",
  // warning ink (#a15c07) instead of solar-600: 4.8:1 on the pale amber background,
  // where solar-600 was only ~2.8:1 for 11px badge text.
  solar: "border-solar-100 bg-solar-50 text-warning",
  neutral: "border-line bg-canvas text-muted",
  danger: "border-danger/20 bg-danger-soft text-danger",
  info: "border-info/20 bg-info-soft text-info",
  success: "border-brand-200 bg-brand-50 text-brand-700",
  warning: "border-solar-100 bg-warning-soft text-warning",
};

export function Badge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-5",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: GroupStatus }) {
  return <Badge tone={GROUP_STATUS_TONE[status]}>{GROUP_STATUS_LABEL[status]}</Badge>;
}

export function DemoBadge({ label = "Dữ liệu minh họa" }: { label?: string }) {
  return (
    <Badge tone="solar" className="uppercase tracking-wide">
      <Leaf size={11} aria-hidden />
      {label}
    </Badge>
  );
}

const ALERT_TONES = {
  info: { box: "border-info/20 bg-info-soft text-info", icon: Info },
  success: { box: "border-brand-200 bg-brand-50 text-brand-800", icon: Leaf },
  warning: { box: "border-solar-100 bg-warning-soft text-warning", icon: AlertCircle },
  danger: { box: "border-danger/20 bg-danger-soft text-danger", icon: ShieldAlert },
} as const;

export function Alert({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof ALERT_TONES;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  const { box, icon: Icon } = ALERT_TONES[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cn("flex gap-3 rounded-md border p-3.5 text-sm leading-relaxed", box, className)}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="space-y-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div>{children}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] border border-dashed border-line-strong bg-white/60 px-6 py-12 text-center">
      {icon ? <div className="text-brand-600">{icon}</div> : null}
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      <p className="max-w-md text-sm leading-relaxed text-muted">{description}</p>
      {action}
    </div>
  );
}

export function Spinner({ label = "Đang tải…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-sm text-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-line-strong border-t-brand-700" />
      {label}
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const percent = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-line"
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={`${value}/${max} thành viên`}
    >
      <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl space-y-2", className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-600">{eyebrow}</p>
      ) : null}
      <h2 className="text-2xl font-semibold text-ink sm:text-3xl">{title}</h2>
      {description ? <p className="text-sm leading-relaxed text-muted sm:text-base">{description}</p> : null}
    </div>
  );
}
