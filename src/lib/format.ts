import type { RequestStatus, TransferStatus, VerificationOutcome, VerificationStatus } from '../../shared/domain/index.ts';

export function formatDateFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTimeFr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export function getStatusTextClass(status: RequestStatus): string {
  switch (status) {
    case 'CLOSED':
    case 'PROCESSED':
      return 'text-[#15803D]';
    case 'IN_VALIDATION':
    case 'PENDING_TRANSFER':
    case 'WAITING_STUDENT':
      return 'text-[#B45309]';
    case 'REJECTED':
      return 'text-[#B91C1C]';
    case 'IN_PROGRESS':
      return 'text-[#1D4ED8]';
    default:
      return 'text-[#475569]';
  }
}

export function getTransferTextClass(status: TransferStatus): string {
  switch (status) {
    case 'ACCEPTED':
      return 'text-[#15803D]';
    case 'PENDING':
      return 'text-[#B45309]';
    case 'REFUSED':
      return 'text-[#B91C1C]';
    default:
      return 'text-[#64748B]';
  }
}

export function getVerificationTextClass(status: VerificationStatus, isOverdue: boolean): string {
  if (status === 'PENDING' && isOverdue) return 'text-[#B91C1C]';
  if (status === 'PENDING') return 'text-[#B45309]';
  if (status === 'ANSWERED') return 'text-[#15803D]';
  return 'text-[#64748B]';
}

export function getOutcomeTextClass(outcome: VerificationOutcome): string {
  return outcome === 'CONFIRMED' ? 'text-[#15803D]' : 'text-[#B45309]';
}
