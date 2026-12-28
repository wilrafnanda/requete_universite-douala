import type { AppSettingsDTO, RequestStatus } from './types.ts';

export class DomainError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = 'DomainError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const ALLOWED_TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  SUBMITTED: ['ROUTED'],
  ROUTED: ['IN_PROGRESS', 'PENDING_TRANSFER', 'WAITING_STUDENT', 'REJECTED'],
  IN_PROGRESS: ['PENDING_TRANSFER', 'IN_VALIDATION', 'WAITING_STUDENT', 'PROCESSED', 'REJECTED'],
  PENDING_TRANSFER: ['ROUTED', 'IN_PROGRESS'],
  IN_VALIDATION: ['PROCESSED', 'IN_PROGRESS', 'REJECTED'],
  WAITING_STUDENT: ['IN_PROGRESS', 'ROUTED', 'REJECTED'],
  PROCESSED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
  REJECTED: [],
};

export function canTransition(
  from: RequestStatus,
  to: RequestStatus,
  settings: Pick<AppSettingsDTO, 'ENABLE_REJECTION' | 'ENABLE_STUDENT_COMPLEMENT'>,
): boolean {
  if (to === 'REJECTED' && !settings.ENABLE_REJECTION) {
    return false;
  }
  if (to === 'WAITING_STUDENT' && !settings.ENABLE_STUDENT_COMPLEMENT) {
    return false;
  }
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertTransition(
  from: RequestStatus,
  to: RequestStatus,
  settings: Pick<AppSettingsDTO, 'ENABLE_REJECTION' | 'ENABLE_STUDENT_COMPLEMENT'>,
): void {
  if (to === 'REJECTED' && !settings.ENABLE_REJECTION) {
    throw new DomainError(
      409,
      'FEATURE_DISABLED',
      "Le rejet des requêtes est désactivé dans les paramètres de l'application.",
    );
  }
  if (to === 'WAITING_STUDENT' && !settings.ENABLE_STUDENT_COMPLEMENT) {
    throw new DomainError(
      409,
      'FEATURE_DISABLED',
      'La demande de complément étudiant est désactivée dans les paramètres.',
    );
  }
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new DomainError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Transition de statut impossible de ${from} vers ${to}.`,
      { from, to },
    );
  }
}

export function canMarkProcessed(request: {
  validationRequired: boolean;
  validatedAt: string | null;
}): boolean {
  if (!request.validationRequired) return true;
  return Boolean(request.validatedAt);
}

export function assertCanMarkProcessed(request: {
  validationRequired: boolean;
  validatedAt: string | null;
}): void {
  if (!canMarkProcessed(request)) {
    throw new DomainError(
      409,
      'VALIDATION_REQUIRED',
      "Cette requête requiert une validation préalable de l'Administration avant d'être marquée comme traitée.",
    );
  }
}
