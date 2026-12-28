import type { EntityDTO, RequestTypeDTO } from './types.ts';
import { DomainError } from './stateMachine.ts';

/**
 * Pure data-driven routing resolver (RG1, RG2).
 * Always reads target rules from the request_types configuration — never hard-codes R1..R6 destinations.
 */
export function resolveInitialEntity(
  requestType: Pick<RequestTypeDTO, 'code' | 'targetKind' | 'targetEntityId' | 'isActive'>,
  studentDepartmentId: string,
  entities: Array<Pick<EntityDTO, 'id' | 'kind' | 'isActive'>>,
): EntityDTO['id'] {
  if (!requestType.isActive) {
    throw new DomainError(
      409,
      'REQUEST_TYPE_INACTIVE',
      `Le type de requête ${requestType.code} est actuellement désactivé.`,
    );
  }

  if (requestType.targetKind === 'DEPARTMENT_OF_STUDENT') {
    const dept = entities.find(
      (e) => e.id === studentDepartmentId && e.kind === 'DEPARTMENT' && e.isActive,
    );
    if (!dept) {
      throw new DomainError(
        400,
        'DEPARTMENT_NOT_FOUND',
        "Le département de l'étudiant est introuvable ou inactif.",
      );
    }
    return dept.id;
  }

  if (!requestType.targetEntityId) {
    throw new DomainError(
      500,
      'ROUTING_MISCONFIGURED',
      `Aucun service destinataire configuré pour le type ${requestType.code}.`,
    );
  }

  const target = entities.find((e) => e.id === requestType.targetEntityId && e.isActive);
  if (!target) {
    throw new DomainError(
      409,
      'TARGET_ENTITY_UNAVAILABLE',
      `Le service destinataire configuré pour ${requestType.code} est inactif ou introuvable.`,
    );
  }
  return target.id;
}
