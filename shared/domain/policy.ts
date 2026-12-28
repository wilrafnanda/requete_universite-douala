import type { EntityDTO, EntityKind, UserDTO } from './types.ts';
import { DomainError } from './stateMachine.ts';

export type PolicyAction =
  | 'REQUEST_CREATE'
  | 'REQUEST_VIEW'
  | 'REQUEST_TAKE'
  | 'REQUEST_PROCESS'
  | 'REQUEST_RESPOND'
  | 'REQUEST_CLOSE'
  | 'REQUEST_REJECT'
  | 'REQUEST_VALIDATE'
  | 'REQUEST_TRANSFER'
  | 'REQUEST_COMMENT_INTERNAL'
  | 'REQUEST_STUDENT_MESSAGE_VIEW'
  | 'REQUEST_STUDENT_MESSAGE_SEND'
  | 'REQUEST_ATTACHMENT_ADD'
  | 'ATTACHMENT_VIEW_INTERNAL'
  | 'VERIFICATION_CREATE'
  | 'VERIFICATION_VIEW'
  | 'VERIFICATION_ANSWER'
  | 'INTERNAL_MESSAGING'
  | 'SUBCONTRACTOR_MANAGE'
  | 'TEACHER_MANAGE'
  | 'ROUTING_CONFIG_MANAGE'
  | 'SETTINGS_MANAGE'
  | 'REGISTRY_IMPORT'
  | 'STATS_VIEW'
  | 'USERS_DIRECTORY_VIEW';

export interface PolicyResource {
  studentId?: string;
  departmentId?: string;
  currentEntityId?: string;
  assigneeId?: string | null;
  typeCode?: string;
  entityId?: string;
  entityKind?: EntityKind;
  teacherId?: string;
  hasTeacherVerification?: boolean;
  isOpen?: boolean;
  attachmentVisibility?: 'INTERNAL' | 'STUDENT';
}

export type PolicyActor = Pick<UserDTO, 'id' | 'kind' | 'entityId' | 'entityKind' | 'isActive'>;

/**
 * Central RBAC Policy Matrix (Section 6 + RG1–RG11).
 * Enforced identically on every backend API endpoint and mirrored in the frontend for UX display only.
 */
export function can(actor: PolicyActor, action: PolicyAction, resource: PolicyResource = {}): boolean {
  if (!actor.isActive) return false;

  const isStudent = actor.kind === 'STUDENT';
  const isTeacher = actor.kind === 'TEACHER';
  const isEntityAdmin = actor.kind === 'ENTITY_ADMIN';
  const isSubcontractor = actor.kind === 'SUBCONTRACTOR';
  const isStaff = isEntityAdmin || isSubcontractor;
  const isInternal = !isStudent;
  const isSameEntity = Boolean(
    resource.currentEntityId && actor.entityId && resource.currentEntityId === actor.entityId,
  );
  const isTargetEntityMatch = Boolean(
    resource.entityId && actor.entityId && resource.entityId === actor.entityId,
  );
  const isOwnerStudent = Boolean(isStudent && resource.studentId && resource.studentId === actor.id);

  switch (action) {
    case 'REQUEST_CREATE':
      return isStudent;

    case 'REQUEST_VIEW':
      if (isStudent) return isOwnerStudent;
      if (isTeacher) {
        return (
          resource.assigneeId === actor.id ||
          resource.teacherId === actor.id ||
          Boolean(resource.hasTeacherVerification)
        );
      }
      if (isStaff) {
        // Administration can also inspect requests awaiting/holding validation or assigned to it
        if (isSameEntity) return true;
        if (actor.entityKind === 'ADMINISTRATION' && resource.currentEntityId === actor.entityId) {
          return true;
        }
        return false;
      }
      return false;

    case 'REQUEST_TAKE':
      return isStaff && isSameEntity;

    case 'REQUEST_PROCESS':
    case 'REQUEST_RESPOND':
    case 'REQUEST_CLOSE':
      if (isStudent) return false;
      if (isTeacher) {
        return (
          resource.typeCode === 'R3' &&
          (resource.assigneeId === actor.id || Boolean(resource.hasTeacherVerification))
        );
      }
      return isStaff && isSameEntity;

    case 'REQUEST_REJECT':
      return isStaff && isSameEntity;

    case 'REQUEST_VALIDATE':
      return isStaff && actor.entityKind === 'ADMINISTRATION';

    case 'REQUEST_TRANSFER':
      if (isStudent) return false;
      if (isTeacher) {
        return (
          resource.assigneeId === actor.id ||
          Boolean(resource.hasTeacherVerification) ||
          resource.teacherId === actor.id
        );
      }
      return isStaff && isSameEntity;

    case 'REQUEST_COMMENT_INTERNAL':
      if (!isInternal) return false;
      if (isTeacher) {
        return resource.assigneeId === actor.id || Boolean(resource.hasTeacherVerification);
      }
      return isStaff && isSameEntity;

    case 'REQUEST_STUDENT_MESSAGE_VIEW':
      if (isStudent) return isOwnerStudent;
      if (isTeacher) {
        return resource.assigneeId === actor.id || Boolean(resource.hasTeacherVerification);
      }
      return isStaff && isSameEntity;

    case 'REQUEST_STUDENT_MESSAGE_SEND':
      if (isStudent) return isOwnerStudent && resource.isOpen !== false;
      return isStaff && isSameEntity;

    case 'REQUEST_ATTACHMENT_ADD':
      if (isStudent) return isOwnerStudent && resource.isOpen !== false;
      if (isTeacher) {
        return resource.assigneeId === actor.id || Boolean(resource.hasTeacherVerification);
      }
      return isStaff && isSameEntity;

    case 'ATTACHMENT_VIEW_INTERNAL':
      return isInternal;

    case 'VERIFICATION_CREATE':
      return isStaff && actor.entityKind === 'DEPARTMENT' && isSameEntity;

    case 'VERIFICATION_VIEW':
      if (isStudent) return false;
      if (isTeacher) return !resource.teacherId || resource.teacherId === actor.id;
      return isStaff && actor.entityKind === 'DEPARTMENT';

    case 'VERIFICATION_ANSWER':
      return isTeacher && resource.teacherId === actor.id;

    case 'INTERNAL_MESSAGING':
    case 'USERS_DIRECTORY_VIEW':
    case 'STATS_VIEW':
      return isInternal;

    case 'SUBCONTRACTOR_MANAGE':
      if (!isEntityAdmin) return false;
      if (resource.entityId) return isTargetEntityMatch;
      return true;

    case 'TEACHER_MANAGE':
      if (!isEntityAdmin || actor.entityKind !== 'DEPARTMENT') return false;
      if (resource.entityId) return isTargetEntityMatch;
      return true;

    case 'ROUTING_CONFIG_MANAGE':
    case 'SETTINGS_MANAGE':
      return isEntityAdmin && actor.entityKind === 'ADMINISTRATION';

    case 'REGISTRY_IMPORT':
      return isEntityAdmin && actor.entityKind === 'IT_UNIT';

    default:
      return false;
  }
}

export function assertCan(
  actor: PolicyActor,
  action: PolicyAction,
  resource: PolicyResource = {},
  message = "Vous n'avez pas l'autorisation d'effectuer cette action.",
): void {
  if (!can(actor, action, resource)) {
    throw new DomainError(403, 'FORBIDDEN', message, { action });
  }
}

/**
 * Teachers can only transfer back to their own department (Section 8, rule 6).
 */
export function assertTransferTargetAllowed(
  actor: PolicyActor,
  targetEntity: Pick<EntityDTO, 'id' | 'kind' | 'isActive'>,
): void {
  if (!targetEntity.isActive) {
    throw new DomainError(409, 'TARGET_ENTITY_INACTIVE', 'Le service destinataire est inactif.');
  }
  if (actor.kind === 'TEACHER') {
    if (!actor.entityId || targetEntity.id !== actor.entityId) {
      throw new DomainError(
        403,
        'TEACHER_TRANSFER_RESTRICTED',
        'Un enseignant peut uniquement transférer une requête vers son propre département.',
      );
    }
  }
}
