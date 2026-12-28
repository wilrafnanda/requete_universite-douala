import type { ReactNode } from 'react';
import {
  REQUEST_STATUS_LABELS_FR,
  type RequestStatus,
} from '../../shared/domain/index.ts';
import { getStatusTextClass } from '../lib/format.ts';

/** Crisp geometric emblem for UnivRequêtes (structured academic dossier motif) */
export function BrandMark({ light = false, size = 24 }: { light?: boolean; size?: number }) {
  const stroke = light ? '#FFFFFF' : '#0F172A';
  const accent = light ? '#60A5FA' : '#1D4ED8';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="3" y="3" width="22" height="22" rx="5" stroke={stroke} strokeWidth="1.75" opacity="0.25" />
      <path d="M8.5 9.5H19.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 14H15.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 18.5H12.5" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="18.25" cy="18.5" r="1.75" fill={accent} />
    </svg>
  );
}

/** Quiet neutral monogram avatar strictly for human actors */
export function AvatarInitials({
  name,
  tone = 'slate',
  size = 'sm',
}: {
  name: string;
  tone?: 'slate' | 'dark' | 'blue';
  size?: 'xs' | 'sm' | 'md';
}) {
  const cleaned = name
    .replace(/^(Dr\.|Pr\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  const initials =
    cleaned.length >= 2
      ? `${cleaned[0][0] ?? ''}${cleaned[cleaned.length - 1][0] ?? ''}`.toUpperCase()
      : (cleaned[0] ?? 'U').slice(0, 2).toUpperCase();

  const sizeCls =
    size === 'xs'
      ? 'w-6 h-6 text-[10px]'
      : size === 'md'
        ? 'w-9 h-9 text-xs'
        : 'w-7 h-7 text-[11px]';

  const toneCls =
    tone === 'dark'
      ? 'bg-white/12 text-white border border-white/15'
      : tone === 'blue'
        ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
        : 'bg-[#F1F5F9] text-[#334155] border border-[#E2E8F0]';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-display font-semibold tracking-tight shrink-0 select-none ${sizeCls} ${toneCls}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  action,
}: {
  kicker?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E2E8F0] pb-5 mb-7">
      <div className="min-w-0">
        {kicker && <p className="text-xs font-medium text-[#64748B] mb-1">{kicker}</p>}
        <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.025em] text-[#0F172A] text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1.5 text-sm text-[#475569] leading-relaxed max-w-2xl">{description}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function StatusText({ status }: { status: RequestStatus }) {
  return (
    <span className={`text-xs font-semibold whitespace-nowrap ${getStatusTextClass(status)}`}>
      {REQUEST_STATUS_LABELS_FR[status]}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-dashed border-[#CBD5E1] bg-white rounded-lg px-6 py-14 text-center">
      <h3 className="font-display text-base font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-1.5 text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="surface-card overflow-hidden">
      <div className="divide-y divide-[#EEF2F6]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="px-5 py-4 flex items-center justify-between gap-4 animate-pulse">
            <div className="h-3.5 w-28 bg-[#E2E8F0] rounded" />
            <div className="h-3.5 flex-1 max-w-sm bg-[#F1F5F9] rounded" />
            <div className="h-3.5 w-24 bg-[#E2E8F0] rounded" />
            <div className="h-3.5 w-20 bg-[#F1F5F9] rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1220]/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-[#EEF2F6]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A]">{title}</h2>
            {description && <p className="mt-1 text-sm text-[#64748B] leading-snug">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] px-2.5 py-1.5 rounded-md hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fermer
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function FieldError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="mt-1.5 text-xs font-medium text-[#B91C1C]">{message}</p>;
}

export function FormInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F1F5F9] disabled:text-[#64748B] ${props.className ?? ''}`}
    />
  );
}

export function FormSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F1F5F9] ${props.className ?? ''}`}
    />
  );
}

export function FormTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] shadow-[0_1px_1px_rgba(15,23,42,0.02)] transition-colors focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F1F5F9] ${props.className ?? ''}`}
    />
  );
}

export function PrimaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white shadow-[0_1px_2px_rgba(29,78,216,0.2)] transition-all duration-150 hover:bg-[#1E40AF] active:translate-y-[0.5px] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${props.className ?? ''}`}
    />
  );
}

export function SecondaryButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-colors duration-150 hover:bg-[#F8FAFC] hover:border-[#94A3B8] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${props.className ?? ''}`}
    />
  );
}

export function DangerButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-md border border-[#FECACA] bg-white px-4 py-2 text-sm font-medium text-[#B91C1C] transition-colors duration-150 hover:bg-[#FEF2F2] hover:border-[#FCA5A5] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 cursor-pointer ${props.className ?? ''}`}
    />
  );
}
