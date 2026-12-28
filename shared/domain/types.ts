export type EntityKind = 'DEPARTMENT' | 'SCOLARITE' | 'IT_UNIT' | 'ADMINISTRATION';

export type UserKind = 'STUDENT' | 'ENTITY_ADMIN' | 'SUBCONTRACTOR' | 'TEACHER';

export type RequestTypeCode = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';

export type TargetKind = 'DEPARTMENT_OF_STUDENT' | 'ENTITY';

export type RequestStatus =
  | 'SUBMITTED'
  | 'ROUTED'
  | 'IN_PROGRESS'
  | 'PENDING_TRANSFER'
  | 'IN_VALIDATION'
  | 'WAITING_STUDENT'
  | 'PROCESSED'
  | 'CLOSED'
  | 'REJECTED';

export type TransferStatus = 'PENDING' | 'ACCEPTED' | 'REFUSED' | 'CANCELLED';

export type AttachmentVisibility = 'INTERNAL' | 'STUDENT';

export type VerificationStatus = 'PENDING' | 'ANSWERED' | 'CANCELLED';

export type VerificationOutcome = 'CONFIRMED' | 'TO_CORRECT';

export type StudentMessageDirection = 'TO_STUDENT' | 'FROM_STUDENT';

export type NotificationType =
  | 'REQUEST_ROUTED'
  | 'REQUEST_STATUS'
  | 'REQUEST_ASSIGNED'
  | 'TRANSFER_REQUESTED'
  | 'TRANSFER_ACCEPTED'
  | 'TRANSFER_REFUSED'
  | 'TRANSFER_CANCELLED'
  | 'VERIFICATION_REQUESTED'
  | 'VERIFICATION_ANSWERED'
  | 'VERIFICATION_OVERDUE'
  | 'MESSAGE_RECEIVED'
  | 'COMPLEMENT_REQUESTED'
  | 'COMPLEMENT_REPLIED';

export interface EntityDTO {
  id: string;
  kind: EntityKind;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProgramDTO {
  id: string;
  name: string;
  departmentId: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentRegistryDTO {
  id: string;
  matricule: string;
  lastName: string;
  firstName: string;
  birthDate: string | null;
  departmentId: string;
  departmentName?: string;
  programId: string;
  programName?: string;
  academicYear: string;
  isActivated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserDTO {
  id: string;
  kind: UserKind;
  login: string;
  displayName: string;
  entityId: string | null;
  entityKind: EntityKind | null;
  entityName: string | null;
  studentRegistryId: string | null;
  matricule: string | null;
  programId: string | null;
  programName: string | null;
  parentAdminId: string | null;
  jobTitle: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestTypeDTO {
  id: string;
  code: RequestTypeCode;
  labelFr: string;
  descriptionFr: string;
  targetKind: TargetKind;
  targetEntityId: string | null;
  targetEntityName?: string | null;
  requiresValidation: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettingsDTO {
  ENABLE_REJECTION: boolean;
  ENABLE_STUDENT_COMPLEMENT: boolean;
}

export interface RequestDTO {
  id: string;
  reference: string;
  studentId: string;
  studentName: string;
  studentMatricule: string;
  departmentId: string;
  departmentName: string;
  programName: string;
  typeId: string;
  typeCode: RequestTypeCode;
  typeLabelFr: string;
  subject: string;
  description: string;
  details: Record<string, unknown>;
  status: RequestStatus;
  previousStatus?: RequestStatus | null;
  currentEntityId: string;
  currentEntityName: string;
  currentEntityKind: EntityKind;
  assigneeId: string | null;
  assigneeName: string | null;
  validationRequired: boolean;
  validatedBy: string | null;
  validatedAt: string | null;
  responseText: string | null;
  rejectionReason: string | null;
  closedAt: string | null;
  hasPendingTransfer: boolean;
  hasOverdueVerification: boolean;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentDTO {
  id: string;
  requestId: string;
  uploadedBy: string;
  uploadedByName: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  visibility: AttachmentVisibility;
  createdAt: string;
}

export interface RequestEventDTO {
  id: string;
  requestId: string;
  actorId: string;
  actorName: string;
  actorRoleLabel: string;
  eventType: string;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  comment: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

export interface TransferDTO {
  id: string;
  requestId: string;
  requestReference: string;
  requestSubject: string;
  requestTypeCode: RequestTypeCode;
  fromEntityId: string;
  fromEntityName: string;
  fromUserId: string;
  fromUserName: string;
  toEntityId: string;
  toEntityName: string;
  toUserId: string | null;
  toUserName: string | null;
  reason: string;
  status: TransferStatus;
  resolutionReason: string | null;
  resolvedBy: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RequestCommentDTO {
  id: string;
  requestId: string;
  authorId: string;
  authorName: string;
  authorRoleLabel: string;
  body: string;
  createdAt: string;
}

export interface StudentMessageDTO {
  id: string;
  requestId: string;
  authorId: string;
  authorName: string;
  authorKind: UserKind;
  body: string;
  direction: StudentMessageDirection;
  createdAt: string;
}

export interface VerificationRequestDTO {
  id: string;
  requestId: string;
  requestReference: string;
  requestSubject: string;
  studentName: string;
  studentMatricule: string;
  courseName: string;
  markShown: number | null;
  markClaimed: number | null;
  requestedBy: string;
  requestedByName: string;
  departmentId: string;
  departmentName: string;
  teacherId: string;
  teacherName: string;
  question: string;
  dueDate: string;
  status: VerificationStatus;
  outcome: VerificationOutcome | null;
  proposedMark: number | null;
  justification: string | null;
  answeredAt: string | null;
  isOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationDTO {
  id: string;
  subject: string;
  requestId: string | null;
  requestReference: string | null;
  createdBy: string;
  createdByName: string;
  participants: Array<{
    userId: string;
    displayName: string;
    entityName: string | null;
    kind: UserKind;
  }>;
  lastMessage: {
    body: string;
    senderName: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MessageDTO {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderEntityName: string | null;
  body: string;
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  requestId: string | null;
  conversationId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface StatsOverviewDTO {
  total: number;
  byStatus: Record<RequestStatus, number>;
  byType: Array<{ code: RequestTypeCode; labelFr: string; count: number }>;
  avgProcessingHours: number | null;
  overdueVerifications: number;
  waitingForMe: number;
  pendingTransfersIncoming: number;
  unreadNotifications: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface RegistryImportReport {
  totalRows: number;
  imported: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; matricule?: string; message: string }>;
}

export const REQUEST_STATUS_LABELS_FR: Record<RequestStatus, string> = {
  SUBMITTED: 'Soumise',
  ROUTED: 'Orientée',
  IN_PROGRESS: 'En cours',
  PENDING_TRANSFER: 'Transfert en attente',
  IN_VALIDATION: 'En validation',
  WAITING_STUDENT: 'Complément attendu',
  PROCESSED: 'Traitée',
  CLOSED: 'Clôturée',
  REJECTED: 'Rejetée',
};

export const USER_KIND_LABELS_FR: Record<UserKind, string> = {
  STUDENT: 'Étudiant',
  ENTITY_ADMIN: 'Administrateur',
  SUBCONTRACTOR: 'Agent sous-traitant',
  TEACHER: 'Enseignant',
};

export const ENTITY_KIND_LABELS_FR: Record<EntityKind, string> = {
  DEPARTMENT: 'Département',
  SCOLARITE: 'Scolarité',
  IT_UNIT: 'Cellule informatique',
  ADMINISTRATION: 'Administration',
};

export const TRANSFER_STATUS_LABELS_FR: Record<TransferStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Accepté',
  REFUSED: 'Refusé',
  CANCELLED: 'Annulé',
};

export const VERIFICATION_STATUS_LABELS_FR: Record<VerificationStatus, string> = {
  PENDING: 'En attente',
  ANSWERED: 'Répondue',
  CANCELLED: 'Annulée',
};

export const VERIFICATION_OUTCOME_LABELS_FR: Record<VerificationOutcome, string> = {
  CONFIRMED: 'Note confirmée',
  TO_CORRECT: 'À corriger',
};

export function getRoleDisplayLabel(user: Pick<UserDTO, 'kind' | 'entityKind'>): string {
  if (user.kind === 'STUDENT') return 'Étudiant';
  if (user.kind === 'TEACHER') return 'Enseignant';
  const entityLabel = user.entityKind ? ENTITY_KIND_LABELS_FR[user.entityKind] : 'Service';
  if (user.kind === 'ENTITY_ADMIN') return `Admin · ${entityLabel}`;
  return `Agent · ${entityLabel}`;
}
