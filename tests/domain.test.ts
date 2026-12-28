import { describe, expect, it } from 'vitest';
import {
  DomainError,
  assertCan,
  assertCanMarkProcessed,
  assertTransferTargetAllowed,
  assertTransition,
  can,
  canTransition,
  parseStudentRegistryCsv,
  resolveInitialEntity,
  validateRequestDetails,
} from '../shared/domain/index.ts';
import { createSeedBundle } from '../shared/seed/fixtures.ts';

const defaultSettings = { ENABLE_STUDENT_COMPLEMENT: true, ENABLE_REJECTION: false };

describe('UnivRequêtes shared domain rules', () => {
  it('routes R1..R6 strictly from request_types configuration (RG1, RG2)', () => {
    const bundle = createSeedBundle();
    const r1 = bundle.requestTypes.find((t) => t.code === 'R1')!;
    const r2 = bundle.requestTypes.find((t) => t.code === 'R2')!;
    const r3 = bundle.requestTypes.find((t) => t.code === 'R3')!;
    const r4 = bundle.requestTypes.find((t) => t.code === 'R4')!;
    const r5 = bundle.requestTypes.find((t) => t.code === 'R5')!;
    const r6 = bundle.requestTypes.find((t) => t.code === 'R6')!;

    expect(resolveInitialEntity(r1, 'ent-dept-info', bundle.entities)).toBe('ent-scolarite');
    expect(resolveInitialEntity(r2, 'ent-dept-math', bundle.entities)).toBe('ent-dept-math');
    expect(resolveInitialEntity(r3, 'ent-dept-phys', bundle.entities)).toBe('ent-dept-phys');
    expect(resolveInitialEntity(r4, 'ent-dept-info', bundle.entities)).toBe('ent-it');
    expect(resolveInitialEntity(r5, 'ent-dept-info', bundle.entities)).toBe('ent-it');
    expect(resolveInitialEntity(r6, 'ent-dept-info', bundle.entities)).toBe('ent-dept-info');

    // Changing routing config dynamically takes immediate effect
    const rerouted = { ...r1, targetEntityId: 'ent-admin' };
    expect(resolveInitialEntity(rerouted, 'ent-dept-info', bundle.entities)).toBe('ent-admin');
  });

  it('validates type-specific schemas for all six types', () => {
    expect(validateRequestDetails('R1', { academicYear: '2025-2026', copies: 2, purpose: 'Bourse' }).success).toBe(true);
    expect(validateRequestDetails('R1', { academicYear: '2025-2026', copies: 9, purpose: 'Bourse' }).success).toBe(false);
    expect(validateRequestDetails('R2', { documentType: 'Relevé de notes', academicYear: '2024-2025' }).success).toBe(true);
    expect(validateRequestDetails('R3', { course: 'INF-302', session: 'Semestre 1', markShown: null, markClaimed: 15 }).success).toBe(true);
    expect(validateRequestDetails('R3', { course: 'INF-302', session: 'Semestre 1', markShown: 24, markClaimed: 15 }).success).toBe(false);
    expect(validateRequestDetails('R4', { currentName: 'Ali', correctName: 'Aly' }).success).toBe(true);
    expect(validateRequestDetails('R5', { currentProgram: 'L3', requestedProgram: 'M1', reason: 'Projet professionnel solide.' }).success).toBe(true);
    expect(validateRequestDetails('R6', { customSubject: 'Stage', customDescription: 'Besoin d’une attestation signée rapidement.' }).success).toBe(true);
  });

  it('enforces student isolation and RBAC matrix (RG3, RG6, RG7, RG8)', () => {
    const bundle = createSeedBundle();
    const student = bundle.users.find((u) => u.id === 'usr-2025info001')!;
    const deptAdmin = bundle.users.find((u) => u.id === 'usr-info-admin')!;
    const deptSub = bundle.users.find((u) => u.id === 'usr-info-sub')!;
    const teacher = bundle.users.find((u) => u.id === 'usr-info-prof1')!;
    const itAdmin = bundle.users.find((u) => u.id === 'usr-it-admin')!;
    const admAdmin = bundle.users.find((u) => u.id === 'usr-adm-admin')!;

    // Student can create & view own, never view another student, never internal messaging/comments
    expect(can(student, 'REQUEST_CREATE')).toBe(true);
    expect(can(student, 'REQUEST_VIEW', { studentId: student.id })).toBe(true);
    expect(can(student, 'REQUEST_VIEW', { studentId: 'other-student' })).toBe(false);
    expect(can(student, 'REQUEST_COMMENT_INTERNAL', { currentEntityId: 'ent-dept-info' })).toBe(false);
    expect(can(student, 'INTERNAL_MESSAGING')).toBe(false);
    expect(can(student, 'REQUEST_TRANSFER', { currentEntityId: 'ent-dept-info' })).toBe(false);

    // Subcontractor can process in own entity but never create accounts
    expect(can(deptSub, 'REQUEST_TAKE', { currentEntityId: 'ent-dept-info' })).toBe(true);
    expect(can(deptSub, 'SUBCONTRACTOR_MANAGE', { entityId: 'ent-dept-info' })).toBe(false);
    expect(can(deptSub, 'TEACHER_MANAGE', { entityId: 'ent-dept-info' })).toBe(false);

    // Only department admin can create teachers
    expect(can(deptAdmin, 'TEACHER_MANAGE', { entityId: 'ent-dept-info' })).toBe(true);
    expect(can(itAdmin, 'TEACHER_MANAGE', { entityId: 'ent-it' })).toBe(false);
    expect(can(admAdmin, 'TEACHER_MANAGE', { entityId: 'ent-admin' })).toBe(false);

    // Teacher limited rights & transfer restricted to own department
    expect(can(teacher, 'VERIFICATION_ANSWER', { teacherId: teacher.id })).toBe(true);
    expect(can(teacher, 'VERIFICATION_ANSWER', { teacherId: 'other-teacher' })).toBe(false);
    expect(can(teacher, 'REQUEST_VIEW', { assigneeId: null, hasTeacherVerification: false })).toBe(false);
    expect(() =>
      assertTransferTargetAllowed(teacher, { id: 'ent-admin', kind: 'ADMINISTRATION', isActive: true }),
    ).toThrow(DomainError);
    expect(() =>
      assertTransferTargetAllowed(teacher, { id: 'ent-dept-info', kind: 'DEPARTMENT', isActive: true }),
    ).not.toThrow();

    // Only IT admin imports registry; only Administration admin edits routing/settings
    expect(can(itAdmin, 'REGISTRY_IMPORT')).toBe(true);
    expect(can(admAdmin, 'REGISTRY_IMPORT')).toBe(false);
    expect(can(admAdmin, 'ROUTING_CONFIG_MANAGE')).toBe(true);
    expect(can(itAdmin, 'ROUTING_CONFIG_MANAGE')).toBe(false);

    // Unauthorized assertCan throws 403
    try {
      assertCan(student, 'INTERNAL_MESSAGING');
      expect.unreachable('should throw');
    } catch (err) {
      expect((err as DomainError).statusCode).toBe(403);
    }
  });

  it('enforces state machine transitions (409) and optional feature flags', () => {
    expect(canTransition('ROUTED', 'IN_PROGRESS', defaultSettings)).toBe(true);
    expect(canTransition('IN_PROGRESS', 'WAITING_STUDENT', defaultSettings)).toBe(true);
    expect(canTransition('IN_PROGRESS', 'REJECTED', defaultSettings)).toBe(false);
    expect(
      canTransition('IN_PROGRESS', 'REJECTED', { ENABLE_STUDENT_COMPLEMENT: true, ENABLE_REJECTION: true }),
    ).toBe(true);
    expect(canTransition('CLOSED', 'IN_PROGRESS', defaultSettings)).toBe(false);

    try {
      assertTransition('CLOSED', 'ROUTED', defaultSettings);
      expect.unreachable('should throw');
    } catch (err) {
      expect((err as DomainError).statusCode).toBe(409);
    }
  });

  it('blocks marking a validation-required request as PROCESSED without Administration approval', () => {
    expect(() => assertCanMarkProcessed({ validationRequired: true, validatedAt: null })).toThrow(DomainError);
    expect(() =>
      assertCanMarkProcessed({ validationRequired: true, validatedAt: new Date().toISOString() }),
    ).not.toThrow();
    expect(() => assertCanMarkProcessed({ validationRequired: false, validatedAt: null })).not.toThrow();
  });

  it('parses and validates student registry CSV files including duplicate detection', () => {
    const csv = [
      'matricule,last_name,first_name,birth_date,department_code,program_name,academic_year',
      '2026INFO901,Diallo,Aminata,2005-03-14,DEPT-INFO,Licence Informatique,2025-2026',
      '2026INFO901,Doublon,Test,2005-01-01,DEPT-INFO,Licence Informatique,2025-2026',
      ',Sans,Matricule,,DEPT-INFO,Licence Informatique,2025-2026',
    ].join('\n');

    const result = parseStudentRegistryCsv(csv);
    expect(result.headerError).toBeUndefined();
    expect(result.rows).toHaveLength(3);
    expect(result.rows[0].error).toBeUndefined();
    expect(result.rows[1].error).toContain('doublon');
    expect(result.rows[2].error).toBeDefined();
  });
});
