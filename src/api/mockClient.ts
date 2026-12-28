import {
  ALLOWED_UPLOAD_MIME_TYPES,
  DomainError,
  MAX_UPLOAD_BYTES,
  activateStudentSchema,
  answerVerificationSchema,
  assertCan,
  assertCanMarkProcessed,
  assertTransferTargetAllowed,
  assertTransition,
  buildEmptyImportReport,
  changePasswordSchema,
  commentSchema,
  createConversationSchema,
  createRequestSchema,
  createStaffAccountSchema,
  createTransferSchema,
  createVerificationSchema,
  getRoleDisplayLabel,
  parseStudentRegistryCsv,
  refuseTransferSchema,
  rejectRequestSchema,
  resolveInitialEntity,
  respondRequestSchema,
  studentMessageSchema,
  validateRequestDetails,
  type AttachmentDTO,
  type NotificationDTO,
  type RequestStatus,
  type RequestTypeCode,
  type StatsOverviewDTO,
  type UserDTO,
} from '../../shared/domain/index.ts';
import { createSeedBundle, type SeedBundle } from '../../shared/seed/fixtures.ts';
import type { AuthSession, RequestListFilters, UnivApiClient } from './client.ts';

const STORAGE_KEY = 'univrequetes_mock_db_v1';

// Volatile browser-memory blobs for uploaded attachments in preview mode
const memoryFileBlobs = new Map<string, Blob>();

function uuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `id-${Math.random().toString(36).slice(2, 11)}-${Date.now()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function loadDb(): SeedBundle {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as SeedBundle;
  } catch {
    // Fallback to fresh seed
  }
  const seeded = createSeedBundle();
  saveDb(seeded);
  return seeded;
}

function saveDb(db: SeedBundle): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota issues in preview
  }
}

function pushNotification(
  db: SeedBundle,
  userIds: string[],
  payload: Pick<NotificationDTO, 'type' | 'title' | 'body' | 'requestId' | 'conversationId'>,
): void {
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  for (const userId of unique) {
    db.notifications.unshift({
      id: uuid(),
      userId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      requestId: payload.requestId ?? null,
      conversationId: payload.conversationId ?? null,
      readAt: null,
      createdAt: nowIso(),
    });
  }
}

function notifyEntityStaff(
  db: SeedBundle,
  entityId: string,
  payload: Pick<NotificationDTO, 'type' | 'title' | 'body' | 'requestId'>,
): void {
  const ids = db.users
    .filter((u) => u.entityId === entityId && u.isActive && (u.kind === 'ENTITY_ADMIN' || u.kind === 'SUBCONTRACTOR'))
    .map((u) => u.id);
  pushNotification(db, ids, { ...payload, conversationId: null });
}

function pushEvent(
  db: SeedBundle,
  requestId: string,
  actor: UserDTO,
  eventType: string,
  fromStatus: RequestStatus | null,
  toStatus: RequestStatus | null,
  comment: string | null,
): void {
  db.events.push({
    id: uuid(),
    requestId,
    actorId: actor.id,
    actorName: actor.displayName,
    actorRoleLabel: getRoleDisplayLabel(actor),
    eventType,
    fromStatus,
    toStatus,
    comment,
    payload: null,
    createdAt: nowIso(),
  });
}

function runOverdueSweep(db: SeedBundle): void {
  const now = Date.now();
  for (const v of db.verifications) {
    const overdue = v.status === 'PENDING' && new Date(v.dueDate).getTime() < now;
    v.isOverdue = overdue;
    const req = db.requests.find((r) => r.id === v.requestId);
    if (req) {
      req.hasOverdueVerification = db.verifications.some(
        (item) => item.requestId === req.id && item.status === 'PENDING' && new Date(item.dueDate).getTime() < now,
      );
    }
  }
}

function makeMockPasswordToken(): string {
  return `mock-session-${uuid()}`;
}

export function createMockApiClient(): UnivApiClient {
  let activeUserId: string | null = null;

  const getDb = () => {
    const db = loadDb();
    runOverdueSweep(db);
    return db;
  };

  const requireUser = (db: SeedBundle): UserDTO => {
    if (!activeUserId) {
      throw new DomainError(401, 'UNAUTHORIZED', 'Authentification requise.');
    }
    const user = db.users.find((u) => u.id === activeUserId && u.isActive);
    if (!user) {
      activeUserId = null;
      throw new DomainError(401, 'UNAUTHORIZED', 'Compte introuvable ou désactivé.');
    }
    return user;
  };

  const hasTeacherVerif = (db: SeedBundle, requestId: string, teacherId: string) =>
    db.verifications.some((v) => v.requestId === requestId && v.teacherId === teacherId);

  const hydrateRequest = (db: SeedBundle, reqId: string) => {
    const r = db.requests.find((item) => item.id === reqId);
    if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
    r.attachmentCount = db.attachments.filter((a) => a.requestId === reqId).length;
    r.hasPendingTransfer = db.transfers.some((t) => t.requestId === reqId && t.status === 'PENDING');
    r.hasOverdueVerification = db.verifications.some(
      (v) => v.requestId === reqId && v.status === 'PENDING' && new Date(v.dueDate).getTime() < Date.now(),
    );
    return { ...r };
  };

  return {
    mode: 'mock',

    resetDemoData() {
      const fresh = createSeedBundle();
      memoryFileBlobs.clear();
      saveDb(fresh);
    },

    async listDemoAccounts() {
      const db = getDb();
      const preferred = [
        'usr-2025info001',
        'usr-2025info003',
        'usr-info-admin',
        'usr-info-sub',
        'usr-info-prof1',
        'usr-scol-admin',
        'usr-it-admin',
        'usr-adm-admin',
      ];
      return preferred
        .map((id) => db.users.find((u) => u.id === id))
        .filter((u): u is UserDTO => Boolean(u));
    },

    async demoLogin(userId: string): Promise<AuthSession> {
      const db = getDb();
      const user = db.users.find((u) => u.id === userId && u.isActive);
      if (!user) throw new DomainError(404, 'USER_NOT_FOUND', 'Compte de démonstration introuvable.');
      activeUserId = user.id;
      user.lastLoginAt = nowIso();
      saveDb(db);
      return { user: { ...user }, accessToken: makeMockPasswordToken() };
    },

    async login(login, password) {
      if (!login.trim() || !password) {
        throw new DomainError(400, 'INVALID_CREDENTIALS', 'Identifiant et mot de passe requis.');
      }
      const db = getDb();
      const user = db.users.find((u) => u.login.toLowerCase() === login.trim().toLowerCase());
      if (!user || !user.isActive) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Identifiant introuvable ou compte désactivé.');
      }
      // Browser demo mode accepts any non-empty password so reviewers can explore freely
      activeUserId = user.id;
      user.lastLoginAt = nowIso();
      saveDb(db);
      return { user: { ...user }, accessToken: makeMockPasswordToken() };
    },

    async activateStudent(matricule, password, confirmPassword) {
      const parsed = activateStudentSchema.safeParse({ matricule, password, confirmPassword });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Données invalides.');
      }
      const db = getDb();
      const norm = matricule.trim().toUpperCase();
      const reg = db.studentRegistry.find((r) => r.matricule.toUpperCase() === norm);
      if (!reg) {
        throw new DomainError(
          404,
          'MATRICULE_NOT_FOUND',
          'Matricule introuvable dans le registre étudiant (essayez par exemple 2025INFO005).',
        );
      }
      if (reg.isActivated) {
        throw new DomainError(409, 'ALREADY_ACTIVATED', 'Ce compte étudiant est déjà activé.');
      }
      const entity = db.entities.find((e) => e.id === reg.departmentId)!;
      const program = db.programs.find((p) => p.id === reg.programId);
      reg.isActivated = true;
      const user: UserDTO = {
        id: `usr-${norm.toLowerCase()}`,
        kind: 'STUDENT',
        login: norm.toLowerCase(),
        displayName: `${reg.firstName} ${reg.lastName}`,
        entityId: reg.departmentId,
        entityKind: entity.kind,
        entityName: entity.name,
        studentRegistryId: reg.id,
        matricule: norm,
        programId: reg.programId,
        programName: program?.name ?? null,
        parentAdminId: null,
        jobTitle: 'Étudiant',
        isActive: true,
        lastLoginAt: nowIso(),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.users.push(user);
      saveDb(db);
      activeUserId = user.id;
      return { user: { ...user }, accessToken: makeMockPasswordToken() };
    },

    async tryRefresh() {
      return null;
    },

    async logout() {
      activeUserId = null;
    },

    async me() {
      const db = getDb();
      return { ...requireUser(db) };
    },

    async changePassword(currentPassword, newPassword, confirmPassword) {
      const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword, confirmPassword });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      }
      const db = getDb();
      requireUser(db);
    },

    async listEntities() {
      const db = getDb();
      requireUser(db);
      return [...db.entities];
    },

    async listPrograms() {
      const db = getDb();
      requireUser(db);
      return [...db.programs];
    },

    async listRequestTypes() {
      const db = getDb();
      requireUser(db);
      return db.requestTypes.map((t) => ({
        ...t,
        targetEntityName:
          t.targetKind === 'DEPARTMENT_OF_STUDENT'
            ? 'Département de l’étudiant'
            : db.entities.find((e) => e.id === t.targetEntityId)?.name ?? null,
      }));
    },

    async updateRequestType(id, patch) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'ROUTING_CONFIG_MANAGE');
      const target = db.requestTypes.find((t) => t.id === id);
      if (!target) throw new DomainError(404, 'NOT_FOUND', 'Type introuvable.');
      if (patch.labelFr !== undefined) target.labelFr = patch.labelFr;
      if (patch.targetKind !== undefined) {
        target.targetKind = patch.targetKind;
        if (patch.targetKind === 'DEPARTMENT_OF_STUDENT') target.targetEntityId = null;
      }
      if (patch.targetEntityId !== undefined) target.targetEntityId = patch.targetEntityId;
      if (patch.requiresValidation !== undefined) target.requiresValidation = patch.requiresValidation;
      if (patch.isActive !== undefined) target.isActive = patch.isActive;
      target.updatedAt = nowIso();
      target.targetEntityName =
        target.targetKind === 'DEPARTMENT_OF_STUDENT'
          ? 'Département de l’étudiant'
          : db.entities.find((e) => e.id === target.targetEntityId)?.name ?? null;
      saveDb(db);
      return { ...target };
    },

    async getSettings() {
      const db = getDb();
      requireUser(db);
      return { ...db.settings };
    },

    async updateSettings(patch) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'SETTINGS_MANAGE');
      if (patch.ENABLE_REJECTION !== undefined) db.settings.ENABLE_REJECTION = patch.ENABLE_REJECTION;
      if (patch.ENABLE_STUDENT_COMPLEMENT !== undefined) {
        db.settings.ENABLE_STUDENT_COMPLEMENT = patch.ENABLE_STUDENT_COMPLEMENT;
      }
      saveDb(db);
      return { ...db.settings };
    },

    async createRequest(input) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'REQUEST_CREATE', {}, 'Seuls les étudiants peuvent soumettre une requête.');
      const parsed = createRequestSchema.safeParse(input);
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Champs invalides.');
      }
      const reqType = db.requestTypes.find((t) => t.id === parsed.data.typeId);
      if (!reqType) throw new DomainError(404, 'TYPE_NOT_FOUND', 'Type de requête introuvable.');
      const detailsCheck = validateRequestDetails(reqType.code as RequestTypeCode, parsed.data.details);
      if (!detailsCheck.success) {
        throw new DomainError(400, 'INVALID_DETAILS', detailsCheck.message, detailsCheck.issues);
      }

      const targetEntityId = resolveInitialEntity(reqType, user.entityId!, db.entities);
      const targetEntity = db.entities.find((e) => e.id === targetEntityId)!;
      const studentDept = db.entities.find((e) => e.id === user.entityId)!;
      const seq = db.requests.length + 101;
      const reference = `REQ-${new Date().getFullYear()}-${String(seq).padStart(6, '0')}`;
      const id = uuid();
      const ts = nowIso();

      db.requests.unshift({
        id,
        reference,
        studentId: user.id,
        studentName: user.displayName,
        studentMatricule: user.matricule ?? '',
        departmentId: studentDept.id,
        departmentName: studentDept.name,
        programName: user.programName ?? '',
        typeId: reqType.id,
        typeCode: reqType.code,
        typeLabelFr: reqType.labelFr,
        subject: parsed.data.subject,
        description: parsed.data.description,
        details: detailsCheck.data,
        status: 'ROUTED',
        previousStatus: null,
        currentEntityId: targetEntity.id,
        currentEntityName: targetEntity.name,
        currentEntityKind: targetEntity.kind,
        assigneeId: null,
        assigneeName: null,
        validationRequired: reqType.requiresValidation,
        validatedBy: null,
        validatedAt: null,
        responseText: null,
        rejectionReason: null,
        closedAt: null,
        hasPendingTransfer: false,
        hasOverdueVerification: false,
        attachmentCount: 0,
        createdAt: ts,
        updatedAt: ts,
      });

      pushEvent(db, id, user, 'REQUEST_CREATED', null, 'SUBMITTED', `Requête ${reqType.code} soumise.`);
      pushEvent(
        db,
        id,
        user,
        'REQUEST_ROUTED',
        'SUBMITTED',
        'ROUTED',
        `Orientée automatiquement vers ${targetEntity.name}.`,
      );
      notifyEntityStaff(db, targetEntity.id, {
        type: 'REQUEST_ROUTED',
        title: `Nouvelle requête ${reqType.code}`,
        body: `${reference} — ${parsed.data.subject}`,
        requestId: id,
      });
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async listRequests(filters: RequestListFilters = {}) {
      const db = getDb();
      const user = requireUser(db);
      const page = Math.max(1, filters.page ?? 1);
      const pageSize = Math.max(1, filters.pageSize ?? 20);

      let rows = db.requests.filter((r) => {
        if (user.kind === 'STUDENT') return r.studentId === user.id;
        if (user.kind === 'TEACHER') {
          return r.assigneeId === user.id || hasTeacherVerif(db, r.id, user.id);
        }
        return r.currentEntityId === user.entityId;
      });

      if (filters.status) rows = rows.filter((r) => r.status === filters.status);
      if (filters.typeCode) rows = rows.filter((r) => r.typeCode === filters.typeCode);
      if (filters.assignee === 'me') rows = rows.filter((r) => r.assigneeId === user.id);
      if (filters.assignee === 'unassigned') rows = rows.filter((r) => !r.assigneeId);
      if (filters.search?.trim()) {
        const q = filters.search.trim().toLowerCase();
        rows = rows.filter(
          (r) =>
            r.reference.toLowerCase().includes(q) ||
            r.subject.toLowerCase().includes(q) ||
            r.studentName.toLowerCase().includes(q) ||
            r.studentMatricule.toLowerCase().includes(q),
        );
      }

      rows = rows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      const total = rows.length;
      const sliced = rows.slice((page - 1) * pageSize, page * pageSize).map((r) => hydrateRequest(db, r.id));

      return {
        items: sliced,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      };
    },

    async getRequest(id) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_VIEW', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      return hydrateRequest(db, id);
    },

    async takeRequest(id) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_TAKE', { currentEntityId: r.currentEntityId });
      assertTransition(r.status, 'IN_PROGRESS', db.settings);
      if (r.assigneeId) {
        throw new DomainError(409, 'ALREADY_ASSIGNED', 'Cette requête est déjà prise en charge.');
      }
      const prev = r.status;
      r.status = 'IN_PROGRESS';
      r.assigneeId = user.id;
      r.assigneeName = user.displayName;
      r.updatedAt = nowIso();
      pushEvent(db, r.id, user, 'REQUEST_TAKEN', prev, 'IN_PROGRESS', `Prise en charge par ${user.displayName}.`);
      pushNotification(db, [r.studentId], {
        type: 'REQUEST_ASSIGNED',
        title: 'Requête prise en charge',
        body: `Votre requête ${r.reference} est en cours de traitement.`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async respondRequest(id, responseText, submitForValidation) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = respondRequestSchema.safeParse({ responseText, submitForValidation });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Réponse invalide.');
      }
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_RESPOND', {
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        typeCode: r.typeCode,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });

      const prev = r.status;
      if (parsed.data.submitForValidation) {
        assertTransition(r.status, 'IN_VALIDATION', db.settings);
        const adminEnt = db.entities.find((e) => e.kind === 'ADMINISTRATION');
        if (!adminEnt) throw new DomainError(500, 'ADMIN_MISSING', 'Service Administration introuvable.');
        r.status = 'IN_VALIDATION';
        r.responseText = parsed.data.responseText;
        r.currentEntityId = adminEnt.id;
        r.currentEntityName = adminEnt.name;
        r.currentEntityKind = adminEnt.kind;
        r.assigneeId = null;
        r.assigneeName = null;
        r.updatedAt = nowIso();
        pushEvent(db, r.id, user, 'SENT_FOR_VALIDATION', prev, 'IN_VALIDATION', 'Soumise à validation de l’Administration.');
        notifyEntityStaff(db, adminEnt.id, {
          type: 'REQUEST_STATUS',
          title: 'Validation requise',
          body: `${r.reference} attend la validation administrative.`,
          requestId: r.id,
        });
      } else {
        assertCanMarkProcessed(r);
        assertTransition(r.status, 'PROCESSED', db.settings);
        r.status = 'PROCESSED';
        r.responseText = parsed.data.responseText;
        r.updatedAt = nowIso();
        pushEvent(db, r.id, user, 'REQUEST_PROCESSED', prev, 'PROCESSED', 'Réponse enregistrée.');
        pushNotification(db, [r.studentId], {
          type: 'REQUEST_STATUS',
          title: 'Requête traitée',
          body: `Une réponse est disponible pour ${r.reference}.`,
          requestId: r.id,
          conversationId: null,
        });
      }
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async validateRequest(id, approved, comment) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'REQUEST_VALIDATE');
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const next: RequestStatus = approved ? 'PROCESSED' : 'IN_PROGRESS';
      assertTransition(r.status, next, db.settings);
      const prev = r.status;
      r.status = next;
      r.validatedBy = approved ? user.id : null;
      r.validatedAt = approved ? nowIso() : null;
      r.updatedAt = nowIso();
      pushEvent(
        db,
        r.id,
        user,
        approved ? 'REQUEST_VALIDATED' : 'VALIDATION_RETURNED',
        prev,
        next,
        comment || (approved ? 'Validée par l’Administration.' : 'Renvoyée pour complément.'),
      );
      pushNotification(db, [r.studentId], {
        type: 'REQUEST_STATUS',
        title: approved ? 'Requête validée' : 'Requête retournée',
        body: `${r.reference} — ${approved ? 'validée par l’Administration' : 'en révision'}.`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async rejectRequest(id, reason) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = rejectRequestSchema.safeParse({ reason });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Motif requis.');
      }
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_REJECT', { currentEntityId: r.currentEntityId });
      assertTransition(r.status, 'REJECTED', db.settings);
      const prev = r.status;
      r.status = 'REJECTED';
      r.rejectionReason = parsed.data.reason;
      r.closedAt = nowIso();
      r.updatedAt = nowIso();
      pushEvent(db, r.id, user, 'REQUEST_REJECTED', prev, 'REJECTED', parsed.data.reason);
      pushNotification(db, [r.studentId], {
        type: 'REQUEST_STATUS',
        title: 'Requête rejetée',
        body: `${r.reference} rejetée : ${parsed.data.reason}`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async closeRequest(id, responseText) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_CLOSE', {
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        typeCode: r.typeCode,
      });
      assertTransition(r.status, 'CLOSED', db.settings);
      const prev = r.status;
      r.status = 'CLOSED';
      if (responseText?.trim()) r.responseText = responseText.trim();
      r.closedAt = nowIso();
      r.updatedAt = nowIso();
      pushEvent(db, r.id, user, 'REQUEST_CLOSED', prev, 'CLOSED', 'Requête clôturée et notifiée à l’étudiant.');
      pushNotification(db, [r.studentId], {
        type: 'REQUEST_STATUS',
        title: 'Requête clôturée',
        body: `Votre requête ${r.reference} est clôturée.`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
      return hydrateRequest(db, id);
    },

    async getRequestEvents(id) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === id);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_VIEW', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      return db.events
        .filter((e) => e.requestId === id)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    },

    async listAttachments(requestId) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_VIEW', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      return db.attachments.filter(
        (a) => a.requestId === requestId && (user.kind !== 'STUDENT' || a.visibility === 'STUDENT'),
      );
    },

    async uploadAttachment(requestId, file, visibility = 'STUDENT') {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_ATTACHMENT_ADD', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
        isOpen: !['CLOSED', 'REJECTED'].includes(r.status),
      });
      if (!(ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(file.type)) {
        throw new DomainError(400, 'INVALID_FILE_TYPE', 'Formats autorisés : PDF, JPG, PNG.');
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        throw new DomainError(400, 'FILE_TOO_LARGE', 'Taille maximale autorisée : 5 Mo.');
      }
      const id = uuid();
      memoryFileBlobs.set(id, file);
      const att: AttachmentDTO = {
        id,
        requestId,
        uploadedBy: user.id,
        uploadedByName: user.displayName,
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        visibility: user.kind === 'STUDENT' ? 'STUDENT' : visibility,
        createdAt: nowIso(),
      };
      db.attachments.unshift(att);
      r.attachmentCount = db.attachments.filter((a) => a.requestId === requestId).length;
      saveDb(db);
      return att;
    },

    async downloadAttachment(attachment) {
      const blob = memoryFileBlobs.get(attachment.id);
      if (!blob) {
        throw new DomainError(404, 'FILE_EXPIRED', 'Fichier indisponible après rechargement en mode démo.');
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = attachment.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },

    async listTransfers() {
      const db = getDb();
      const user = requireUser(db);
      if (user.kind === 'STUDENT') throw new DomainError(403, 'FORBIDDEN', 'Accès réservé.');
      return db.transfers
        .filter((t) =>
          user.kind === 'TEACHER'
            ? t.fromUserId === user.id || t.toUserId === user.id
            : t.fromEntityId === user.entityId || t.toEntityId === user.entityId,
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },

    async createTransfer(requestId, toEntityId, reason, toUserId) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = createTransferSchema.safeParse({ toEntityId, reason, toUserId });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Motif requis.');
      }
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_TRANSFER', {
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      const targetEntity = db.entities.find((e) => e.id === toEntityId);
      if (!targetEntity) throw new DomainError(404, 'ENTITY_NOT_FOUND', 'Service introuvable.');
      assertTransferTargetAllowed(user, targetEntity);
      assertTransition(r.status, 'PENDING_TRANSFER', db.settings);

      const targetUser = toUserId ? db.users.find((u) => u.id === toUserId) : null;
      const prev = r.status;
      r.previousStatus = prev;
      r.status = 'PENDING_TRANSFER';
      r.hasPendingTransfer = true;
      r.updatedAt = nowIso();

      db.transfers.unshift({
        id: uuid(),
        requestId: r.id,
        requestReference: r.reference,
        requestSubject: r.subject,
        requestTypeCode: r.typeCode,
        fromEntityId: r.currentEntityId,
        fromEntityName: r.currentEntityName,
        fromUserId: user.id,
        fromUserName: user.displayName,
        toEntityId: targetEntity.id,
        toEntityName: targetEntity.name,
        toUserId: targetUser?.id ?? null,
        toUserName: targetUser?.displayName ?? null,
        reason: parsed.data.reason,
        status: 'PENDING',
        resolutionReason: null,
        resolvedBy: null,
        resolvedByName: null,
        resolvedAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });

      pushEvent(db, r.id, user, 'TRANSFER_REQUESTED', prev, 'PENDING_TRANSFER', `Transfert demandé vers ${targetEntity.name} : ${parsed.data.reason}`);
      if (targetUser) {
        pushNotification(db, [targetUser.id], {
          type: 'TRANSFER_REQUESTED',
          title: 'Transfert en attente',
          body: `${r.reference} vous est proposée en transfert.`,
          requestId: r.id,
          conversationId: null,
        });
      } else {
        notifyEntityStaff(db, targetEntity.id, {
          type: 'TRANSFER_REQUESTED',
          title: 'Transfert entrant',
          body: `${r.reference} — ${parsed.data.reason}`,
          requestId: r.id,
        });
      }
      saveDb(db);
    },

    async acceptTransfer(transferId) {
      const db = getDb();
      const user = requireUser(db);
      const t = db.transfers.find((item) => item.id === transferId);
      if (!t) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (t.status !== 'PENDING') throw new DomainError(409, 'ALREADY_RESOLVED', 'Transfert déjà résolu.');
      const isRecipient =
        (t.toUserId && t.toUserId === user.id) ||
        (!t.toUserId && user.kind !== 'TEACHER' && user.entityId === t.toEntityId);
      if (!isRecipient) throw new DomainError(403, 'FORBIDDEN', 'Non autorisé.');

      const r = db.requests.find((item) => item.id === t.requestId)!;
      const targetEntity = db.entities.find((e) => e.id === t.toEntityId)!;
      const next: RequestStatus = t.toUserId ? 'IN_PROGRESS' : 'ROUTED';
      t.status = 'ACCEPTED';
      t.resolvedBy = user.id;
      t.resolvedByName = user.displayName;
      t.resolvedAt = nowIso();
      r.currentEntityId = targetEntity.id;
      r.currentEntityName = targetEntity.name;
      r.currentEntityKind = targetEntity.kind;
      r.assigneeId = t.toUserId ?? null;
      r.assigneeName = t.toUserName ?? null;
      r.status = next;
      r.previousStatus = null;
      r.hasPendingTransfer = false;
      r.updatedAt = nowIso();

      pushEvent(db, r.id, user, 'TRANSFER_ACCEPTED', 'PENDING_TRANSFER', next, `Accepté par ${user.displayName}.`);
      pushNotification(db, [t.fromUserId], {
        type: 'TRANSFER_ACCEPTED',
        title: 'Transfert accepté',
        body: `${r.reference} acceptée par ${user.displayName}.`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
    },

    async refuseTransfer(transferId, reason) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = refuseTransferSchema.safeParse({ reason });
      if (!parsed.success) {
        throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Motif obligatoire.');
      }
      const t = db.transfers.find((item) => item.id === transferId);
      if (!t) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (t.status !== 'PENDING') throw new DomainError(409, 'ALREADY_RESOLVED', 'Transfert déjà résolu.');
      const isRecipient =
        (t.toUserId && t.toUserId === user.id) ||
        (!t.toUserId && user.kind !== 'TEACHER' && user.entityId === t.toEntityId);
      if (!isRecipient) throw new DomainError(403, 'FORBIDDEN', 'Non autorisé.');

      const r = db.requests.find((item) => item.id === t.requestId)!;
      const restore = r.previousStatus || 'IN_PROGRESS';
      t.status = 'REFUSED';
      t.resolutionReason = parsed.data.reason;
      t.resolvedBy = user.id;
      t.resolvedByName = user.displayName;
      t.resolvedAt = nowIso();
      r.status = restore;
      r.previousStatus = null;
      r.hasPendingTransfer = false;
      r.updatedAt = nowIso();

      pushEvent(db, r.id, user, 'TRANSFER_REFUSED', 'PENDING_TRANSFER', restore, `Refusé : ${parsed.data.reason}`);
      pushNotification(db, [t.fromUserId], {
        type: 'TRANSFER_REFUSED',
        title: 'Transfert refusé',
        body: `${r.reference} refusé : ${parsed.data.reason}`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
    },

    async cancelTransfer(transferId) {
      const db = getDb();
      const user = requireUser(db);
      const t = db.transfers.find((item) => item.id === transferId);
      if (!t) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (t.status !== 'PENDING') throw new DomainError(409, 'ALREADY_RESOLVED', 'Transfert déjà résolu.');
      if (t.fromUserId !== user.id) throw new DomainError(403, 'FORBIDDEN', 'Non autorisé.');

      const r = db.requests.find((item) => item.id === t.requestId)!;
      const restore = r.previousStatus || 'IN_PROGRESS';
      t.status = 'CANCELLED';
      t.resolvedBy = user.id;
      t.resolvedByName = user.displayName;
      t.resolvedAt = nowIso();
      r.status = restore;
      r.previousStatus = null;
      r.hasPendingTransfer = false;
      r.updatedAt = nowIso();

      pushEvent(db, r.id, user, 'TRANSFER_CANCELLED', 'PENDING_TRANSFER', restore, 'Transfert annulé par l’expéditeur.');
      saveDb(db);
    },

    async listComments(requestId) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_COMMENT_INTERNAL', {
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      return db.comments.filter((c) => c.requestId === requestId);
    },

    async addComment(requestId, body) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = commentSchema.safeParse({ body });
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Vide.');
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_COMMENT_INTERNAL', {
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      const item = {
        id: uuid(),
        requestId,
        authorId: user.id,
        authorName: user.displayName,
        authorRoleLabel: getRoleDisplayLabel(user),
        body: parsed.data.body,
        createdAt: nowIso(),
      };
      db.comments.push(item);
      saveDb(db);
      return item;
    },

    async listStudentMessages(requestId) {
      const db = getDb();
      const user = requireUser(db);
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_STUDENT_MESSAGE_VIEW', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        assigneeId: r.assigneeId,
        hasTeacherVerification: user.kind === 'TEACHER' && hasTeacherVerif(db, r.id, user.id),
      });
      return db.studentMessages.filter((m) => m.requestId === requestId);
    },

    async addStudentMessage(requestId, body, requestComplement) {
      const db = getDb();
      const user = requireUser(db);
      if (!db.settings.ENABLE_STUDENT_COMPLEMENT) {
        throw new DomainError(409, 'FEATURE_DISABLED', 'Les échanges de complément sont désactivés.');
      }
      const parsed = studentMessageSchema.safeParse({ body, requestComplement });
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Vide.');
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_STUDENT_MESSAGE_SEND', {
        studentId: r.studentId,
        currentEntityId: r.currentEntityId,
        isOpen: !['CLOSED', 'REJECTED'].includes(r.status),
      });

      const direction = user.kind === 'STUDENT' ? 'FROM_STUDENT' : 'TO_STUDENT';
      const msg = {
        id: uuid(),
        requestId,
        authorId: user.id,
        authorName: user.displayName,
        authorKind: user.kind,
        body: parsed.data.body,
        direction: direction as 'TO_STUDENT' | 'FROM_STUDENT',
        createdAt: nowIso(),
      };
      db.studentMessages.push(msg);

      if (direction === 'TO_STUDENT' && requestComplement) {
        assertTransition(r.status, 'WAITING_STUDENT', db.settings);
        const prev = r.status;
        r.status = 'WAITING_STUDENT';
        r.updatedAt = nowIso();
        pushEvent(db, r.id, user, 'COMPLEMENT_REQUESTED', prev, 'WAITING_STUDENT', 'Complément demandé à l’étudiant.');
        pushNotification(db, [r.studentId], {
          type: 'COMPLEMENT_REQUESTED',
          title: 'Complément demandé',
          body: `${r.reference} : un service attend votre réponse.`,
          requestId: r.id,
          conversationId: null,
        });
      } else if (direction === 'FROM_STUDENT' && r.status === 'WAITING_STUDENT') {
        r.status = 'IN_PROGRESS';
        r.updatedAt = nowIso();
        pushEvent(db, r.id, user, 'COMPLEMENT_REPLIED', 'WAITING_STUDENT', 'IN_PROGRESS', 'Complément transmis par l’étudiant.');
        notifyEntityStaff(db, r.currentEntityId, {
          type: 'COMPLEMENT_REPLIED',
          title: 'Réponse étudiante reçue',
          body: `${r.reference} — un complément a été déposé.`,
          requestId: r.id,
        });
      }
      saveDb(db);
      return msg;
    },

    async listVerifications() {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'VERIFICATION_VIEW');
      return db.verifications
        .filter((v) =>
          user.kind === 'TEACHER' ? v.teacherId === user.id : v.departmentId === user.entityId,
        )
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    },

    async createVerification(requestId, teacherId, question, dueDate) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = createVerificationSchema.safeParse({ teacherId, question, dueDate });
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      const r = db.requests.find((item) => item.id === requestId);
      if (!r) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'VERIFICATION_CREATE', { currentEntityId: r.currentEntityId });
      const teacher = db.users.find(
        (u) => u.id === teacherId && u.kind === 'TEACHER' && u.entityId === user.entityId && u.isActive,
      );
      if (!teacher) throw new DomainError(404, 'TEACHER_NOT_FOUND', 'Enseignant introuvable.');

      const details = r.details as Record<string, unknown>;
      const dueIso = new Date(parsed.data.dueDate).toISOString();
      db.verifications.unshift({
        id: uuid(),
        requestId: r.id,
        requestReference: r.reference,
        requestSubject: r.subject,
        studentName: r.studentName,
        studentMatricule: r.studentMatricule,
        courseName: String(details.course ?? ''),
        markShown: typeof details.markShown === 'number' ? details.markShown : null,
        markClaimed: typeof details.markClaimed === 'number' ? details.markClaimed : null,
        requestedBy: user.id,
        requestedByName: user.displayName,
        departmentId: user.entityId!,
        departmentName: user.entityName ?? '',
        teacherId: teacher.id,
        teacherName: teacher.displayName,
        question: parsed.data.question,
        dueDate: dueIso,
        status: 'PENDING',
        outcome: null,
        proposedMark: null,
        justification: null,
        answeredAt: null,
        isOverdue: new Date(dueIso).getTime() < Date.now(),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      pushEvent(db, r.id, user, 'VERIFICATION_REQUESTED', r.status, r.status, `Vérification demandée à ${teacher.displayName}.`);
      pushNotification(db, [teacher.id], {
        type: 'VERIFICATION_REQUESTED',
        title: 'Nouvelle vérification demandée',
        body: `${r.reference} — échéance le ${new Date(dueIso).toLocaleDateString('fr-FR')}.`,
        requestId: r.id,
        conversationId: null,
      });
      saveDb(db);
    },

    async answerVerification(verificationId, outcome, proposedMark, justification) {
      const db = getDb();
      const user = requireUser(db);
      const parsed = answerVerificationSchema.safeParse({ outcome, proposedMark, justification });
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      const v = db.verifications.find((item) => item.id === verificationId);
      if (!v) throw new DomainError(404, 'VERIFICATION_NOT_FOUND', 'Vérification introuvable.');
      assertCan(user, 'VERIFICATION_ANSWER', { teacherId: v.teacherId });
      if (v.status !== 'PENDING') throw new DomainError(409, 'ALREADY_ANSWERED', 'Déjà répondue.');

      v.status = 'ANSWERED';
      v.outcome = parsed.data.outcome;
      v.proposedMark = parsed.data.proposedMark;
      v.justification = parsed.data.justification;
      v.answeredAt = nowIso();
      v.isOverdue = false;
      v.updatedAt = nowIso();

      pushEvent(
        db,
        v.requestId,
        user,
        'VERIFICATION_ANSWERED',
        null,
        null,
        `Réponse de ${user.displayName} : ${parsed.data.outcome === 'CONFIRMED' ? 'Note confirmée' : 'À corriger'}.`,
      );
      pushNotification(db, [v.requestedBy], {
        type: 'VERIFICATION_ANSWERED',
        title: 'Réponse de vérification reçue',
        body: `${user.displayName} a répondu pour ${v.requestReference}.`,
        requestId: v.requestId,
        conversationId: null,
      });
      saveDb(db);
    },

    async listDirectory() {
      const db = getDb();
      assertCan(requireUser(db), 'USERS_DIRECTORY_VIEW');
      return db.users.filter((u) => u.kind !== 'STUDENT' && u.isActive);
    },

    async listConversations() {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'INTERNAL_MESSAGING');
      const memberships = db.conversationParticipants.filter((p) => p.userId === user.id);
      const ids = new Set(memberships.map((m) => m.conversationId));
      return db.conversations
        .filter((c) => ids.has(c.id))
        .map((c) => {
          const msgs = db.messages
            .filter((m) => m.conversationId === c.id)
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          const mem = memberships.find((m) => m.conversationId === c.id);
          const unreadCount = msgs.filter(
            (m) =>
              m.senderId !== user.id &&
              (!mem?.lastReadAt || new Date(m.createdAt).getTime() > new Date(mem.lastReadAt).getTime()),
          ).length;
          return {
            ...c,
            lastMessage: msgs[0]
              ? { body: msgs[0].body, senderName: msgs[0].senderName, createdAt: msgs[0].createdAt }
              : null,
            unreadCount,
          };
        })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    },

    async createConversation(input) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'INTERNAL_MESSAGING');
      const parsed = createConversationSchema.safeParse(input);
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      const partIds = Array.from(new Set([user.id, ...parsed.data.participantIds]));
      const members = db.users.filter((u) => partIds.includes(u.id) && u.kind !== 'STUDENT' && u.isActive);
      if (members.length < 2) throw new DomainError(400, 'INVALID_PARTICIPANTS', 'Choisissez au moins un interlocuteur.');

      const convId = uuid();
      const req = parsed.data.requestId ? db.requests.find((r) => r.id === parsed.data.requestId) : null;
      const ts = nowIso();
      db.conversations.unshift({
        id: convId,
        subject: parsed.data.subject,
        requestId: req?.id ?? null,
        requestReference: req?.reference ?? null,
        createdBy: user.id,
        createdByName: user.displayName,
        participants: members.map((m) => ({
          userId: m.id,
          displayName: m.displayName,
          entityName: m.entityName,
          kind: m.kind,
        })),
        lastMessage: { body: parsed.data.body, senderName: user.displayName, createdAt: ts },
        unreadCount: 0,
        createdAt: ts,
        updatedAt: ts,
      });
      for (const m of members) {
        db.conversationParticipants.push({
          conversationId: convId,
          userId: m.id,
          lastReadAt: m.id === user.id ? ts : null,
        });
      }
      db.messages.push({
        id: uuid(),
        conversationId: convId,
        senderId: user.id,
        senderName: user.displayName,
        senderEntityName: user.entityName,
        body: parsed.data.body,
        createdAt: ts,
      });
      pushNotification(
        db,
        members.filter((m) => m.id !== user.id).map((m) => m.id),
        {
          type: 'MESSAGE_RECEIVED',
          title: 'Nouveau message interne',
          body: `${user.displayName} : ${parsed.data.subject}`,
          requestId: req?.id ?? null,
          conversationId: convId,
        },
      );
      saveDb(db);
      return { id: convId };
    },

    async listMessages(conversationId) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'INTERNAL_MESSAGING');
      const ok = db.conversationParticipants.some((p) => p.conversationId === conversationId && p.userId === user.id);
      if (!ok) throw new DomainError(403, 'FORBIDDEN', 'Accès refusé.');
      return db.messages
        .filter((m) => m.conversationId === conversationId)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    },

    async sendMessage(conversationId, body) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'INTERNAL_MESSAGING');
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (!conv) throw new DomainError(404, 'NOT_FOUND', 'Conversation introuvable.');
      const ok = db.conversationParticipants.some((p) => p.conversationId === conversationId && p.userId === user.id);
      if (!ok) throw new DomainError(403, 'FORBIDDEN', 'Accès refusé.');

      const ts = nowIso();
      const msg = {
        id: uuid(),
        conversationId,
        senderId: user.id,
        senderName: user.displayName,
        senderEntityName: user.entityName,
        body: body.trim(),
        createdAt: ts,
      };
      db.messages.push(msg);
      conv.updatedAt = ts;
      const myMem = db.conversationParticipants.find((p) => p.conversationId === conversationId && p.userId === user.id);
      if (myMem) myMem.lastReadAt = ts;
      const others = db.conversationParticipants
        .filter((p) => p.conversationId === conversationId && p.userId !== user.id)
        .map((p) => p.userId);
      pushNotification(db, others, {
        type: 'MESSAGE_RECEIVED',
        title: 'Nouveau message interne',
        body: `${user.displayName} : ${msg.body.slice(0, 80)}`,
        requestId: conv.requestId,
        conversationId,
      });
      saveDb(db);
      return msg;
    },

    async markConversationRead(conversationId) {
      const db = getDb();
      const user = requireUser(db);
      const mem = db.conversationParticipants.find((p) => p.conversationId === conversationId && p.userId === user.id);
      if (mem) {
        mem.lastReadAt = nowIso();
        saveDb(db);
      }
    },

    async listSubcontractors(entityId) {
      const db = getDb();
      assertCan(requireUser(db), 'SUBCONTRACTOR_MANAGE', { entityId });
      return db.users.filter((u) => u.entityId === entityId && u.kind === 'SUBCONTRACTOR');
    },

    async createSubcontractor(entityId, input) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'SUBCONTRACTOR_MANAGE', { entityId });
      const parsed = createStaffAccountSchema.safeParse(input);
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      if (db.users.some((u) => u.login.toLowerCase() === parsed.data.login.toLowerCase())) {
        throw new DomainError(409, 'LOGIN_EXISTS', 'Cet identifiant existe déjà.');
      }
      const entity = db.entities.find((e) => e.id === entityId)!;
      const created: UserDTO = {
        id: uuid(),
        kind: 'SUBCONTRACTOR',
        login: parsed.data.login.toLowerCase(),
        displayName: parsed.data.displayName,
        entityId: entity.id,
        entityKind: entity.kind,
        entityName: entity.name,
        studentRegistryId: null,
        matricule: null,
        programId: null,
        programName: null,
        parentAdminId: user.id,
        jobTitle: parsed.data.jobTitle || 'Agent sous-traitant',
        isActive: true,
        lastLoginAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.users.push(created);
      saveDb(db);
      return created;
    },

    async listTeachers(departmentId) {
      const db = getDb();
      const user = requireUser(db);
      if (user.kind === 'STUDENT' || user.entityId !== departmentId) {
        throw new DomainError(403, 'FORBIDDEN', 'Accès refusé.');
      }
      return db.users.filter((u) => u.entityId === departmentId && u.kind === 'TEACHER');
    },

    async createTeacher(departmentId, input) {
      const db = getDb();
      const user = requireUser(db);
      assertCan(user, 'TEACHER_MANAGE', { entityId: departmentId });
      const parsed = createStaffAccountSchema.safeParse(input);
      if (!parsed.success) throw new DomainError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Erreur.');
      if (db.users.some((u) => u.login.toLowerCase() === parsed.data.login.toLowerCase())) {
        throw new DomainError(409, 'LOGIN_EXISTS', 'Cet identifiant existe déjà.');
      }
      const dept = db.entities.find((e) => e.id === departmentId)!;
      const created: UserDTO = {
        id: uuid(),
        kind: 'TEACHER',
        login: parsed.data.login.toLowerCase(),
        displayName: parsed.data.displayName,
        entityId: dept.id,
        entityKind: dept.kind,
        entityName: dept.name,
        studentRegistryId: null,
        matricule: null,
        programId: null,
        programName: null,
        parentAdminId: user.id,
        jobTitle: 'Enseignant',
        isActive: true,
        lastLoginAt: null,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      };
      db.users.push(created);
      saveDb(db);
      return created;
    },

    async patchUser(userId, input) {
      const db = getDb();
      const user = requireUser(db);
      const target = db.users.find((u) => u.id === userId);
      if (!target) throw new DomainError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
      if (target.kind === 'TEACHER') {
        assertCan(user, 'TEACHER_MANAGE', { entityId: target.entityId ?? undefined });
      } else if (target.kind === 'SUBCONTRACTOR') {
        assertCan(user, 'SUBCONTRACTOR_MANAGE', { entityId: target.entityId ?? undefined });
      } else {
        throw new DomainError(403, 'FORBIDDEN', 'Modification interdite.');
      }
      if (input.isActive !== undefined) target.isActive = input.isActive;
      if (input.displayName !== undefined) target.displayName = input.displayName;
      if (input.jobTitle !== undefined) target.jobTitle = input.jobTitle;
      target.updatedAt = nowIso();
      saveDb(db);
      return { ...target };
    },

    async listStudentRegistry() {
      const db = getDb();
      assertCan(requireUser(db), 'REGISTRY_IMPORT');
      return [...db.studentRegistry];
    },

    async importStudentRegistryCsv(csv) {
      const db = getDb();
      assertCan(requireUser(db), 'REGISTRY_IMPORT');
      const parsed = parseStudentRegistryCsv(csv);
      if (parsed.headerError) throw new DomainError(400, 'INVALID_CSV', parsed.headerError);
      const report = buildEmptyImportReport(parsed.rows.length);

      for (const row of parsed.rows) {
        if (row.error) {
          report.skipped += 1;
          report.errors.push({ row: row.rowNumber, matricule: row.matricule, message: row.error });
          continue;
        }
        const dept = db.entities.find(
          (e) => e.kind === 'DEPARTMENT' && e.code.toUpperCase() === row.departmentCode,
        );
        if (!dept) {
          report.skipped += 1;
          report.errors.push({
            row: row.rowNumber,
            matricule: row.matricule,
            message: `Code département inconnu : ${row.departmentCode}.`,
          });
          continue;
        }
        let prog = db.programs.find((p) => p.departmentId === dept.id && p.name === row.programName);
        if (!prog) {
          prog = { id: uuid(), name: row.programName, departmentId: dept.id, createdAt: nowIso(), updatedAt: nowIso() };
          db.programs.push(prog);
        }
        const existing = db.studentRegistry.find((s) => s.matricule === row.matricule);
        if (existing) {
          existing.lastName = row.lastName;
          existing.firstName = row.firstName;
          existing.birthDate = row.birthDate;
          existing.departmentId = dept.id;
          existing.departmentName = dept.name;
          existing.programId = prog.id;
          existing.programName = prog.name;
          existing.academicYear = row.academicYear;
          existing.updatedAt = nowIso();
          report.updated += 1;
        } else {
          db.studentRegistry.push({
            id: uuid(),
            matricule: row.matricule,
            lastName: row.lastName,
            firstName: row.firstName,
            birthDate: row.birthDate,
            departmentId: dept.id,
            departmentName: dept.name,
            programId: prog.id,
            programName: prog.name,
            academicYear: row.academicYear,
            isActivated: false,
            createdAt: nowIso(),
            updatedAt: nowIso(),
          });
          report.imported += 1;
        }
      }
      saveDb(db);
      return report;
    },

    async getStatsOverview(): Promise<StatsOverviewDTO> {
      const db = getDb();
      const user = requireUser(db);
      const scoped = db.requests.filter((r) => {
        if (user.kind === 'STUDENT') return r.studentId === user.id;
        if (user.kind === 'TEACHER') return r.assigneeId === user.id || hasTeacherVerif(db, r.id, user.id);
        return r.currentEntityId === user.entityId;
      });
      const byStatus: StatsOverviewDTO['byStatus'] = {
        SUBMITTED: 0,
        ROUTED: 0,
        IN_PROGRESS: 0,
        PENDING_TRANSFER: 0,
        IN_VALIDATION: 0,
        WAITING_STUDENT: 0,
        PROCESSED: 0,
        CLOSED: 0,
        REJECTED: 0,
      };
      let durSum = 0;
      let durCount = 0;
      let waitingForMe = 0;
      for (const r of scoped) {
        byStatus[r.status] += 1;
        if (r.closedAt) {
          durSum += new Date(r.closedAt).getTime() - new Date(r.createdAt).getTime();
          durCount += 1;
        }
        if (user.kind === 'STUDENT' && r.status === 'WAITING_STUDENT') waitingForMe += 1;
        if (user.kind !== 'STUDENT' && r.assigneeId === user.id && r.status === 'IN_PROGRESS') waitingForMe += 1;
      }

      const pendingTransfersIncoming =
        user.kind === 'STUDENT'
          ? 0
          : db.transfers.filter(
              (t) =>
                t.status === 'PENDING' &&
                ((t.toUserId && t.toUserId === user.id) ||
                  (!t.toUserId && user.kind !== 'TEACHER' && t.toEntityId === user.entityId)),
            ).length;

      const overdueVerifications = db.verifications.filter(
        (v) =>
          v.status === 'PENDING' &&
          new Date(v.dueDate).getTime() < Date.now() &&
          (user.kind === 'TEACHER'
            ? v.teacherId === user.id
            : user.entityKind === 'DEPARTMENT' && v.departmentId === user.entityId),
      ).length;

      return {
        total: scoped.length,
        byStatus,
        byType: db.requestTypes.map((t) => ({
          code: t.code,
          labelFr: t.labelFr,
          count: scoped.filter((r) => r.typeCode === t.code).length,
        })),
        avgProcessingHours:
          durCount > 0 ? Math.round((durSum / durCount / 3600000) * 10) / 10 : null,
        overdueVerifications,
        waitingForMe,
        pendingTransfersIncoming,
        unreadNotifications: db.notifications.filter((n) => n.userId === user.id && !n.readAt).length,
      };
    },

    async listNotifications() {
      const db = getDb();
      const user = requireUser(db);
      return db.notifications
        .filter((n) => n.userId === user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },

    async markNotificationRead(id) {
      const db = getDb();
      const user = requireUser(db);
      const n = db.notifications.find((item) => item.id === id && item.userId === user.id);
      if (n && !n.readAt) {
        n.readAt = nowIso();
        saveDb(db);
      }
    },

    async markAllNotificationsRead() {
      const db = getDb();
      const user = requireUser(db);
      const ts = nowIso();
      for (const n of db.notifications) {
        if (n.userId === user.id && !n.readAt) n.readAt = ts;
      }
      saveDb(db);
    },
  };
}
