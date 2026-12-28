import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  DomainError,
  activateStudentSchema,
  answerVerificationSchema,
  assertCan,
  assertCanMarkProcessed,
  assertTransferTargetAllowed,
  assertTransition,
  buildEmptyImportReport,
  changePasswordSchema,
  closeRequestSchema,
  commentSchema,
  createConversationSchema,
  createRequestSchema,
  createStaffAccountSchema,
  createTransferSchema,
  createVerificationSchema,
  getRoleDisplayLabel,
  loginSchema,
  parseStudentRegistryCsv,
  patchRequestTypeSchema,
  patchSettingsSchema,
  patchUserSchema,
  refuseTransferSchema,
  rejectRequestSchema,
  resolveInitialEntity,
  respondRequestSchema,
  sendMessageSchema,
  studentMessageSchema,
  validateRequestDetails,
  validateRequestSchema,
  type AppSettingsDTO,
  type EntityDTO,
  type RequestStatus,
  type RequestTypeCode,
  type RequestTypeDTO,
  type UserDTO,
} from '../shared/domain/index.ts';
import {
  AppSettingModel,
  AttachmentModel,
  ConversationModel,
  ConversationParticipantModel,
  EntityModel,
  MessageModel,
  NotificationModel,
  ProgramModel,
  RefreshTokenModel,
  RequestCommentModel,
  RequestEventModel,
  RequestModel,
  RequestTypeModel,
  StudentMessageModel,
  StudentRegistryModel,
  TransferModel,
  UserModel,
  VerificationModel,
} from './models.ts';
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookie,
  hashPassword,
  hashToken,
  hydrateUserDTO,
  persistRefreshToken,
  requireAuth,
  setRefreshCookie,
  signAccessToken,
  signRefreshToken,
  verifyCsrfOrigin,
  verifyPassword,
  verifyRefreshToken,
  type AuthedRequest,
} from './auth.ts';
import { getStorageDriver } from './storage.ts';
import { openApiSpec, renderDocsHtml } from './openapi.ts';

function asyncHandler(
  fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req as AuthedRequest, res, next).catch(next);
  };
}

function parseOrThrow<T>(schema: { safeParse: (d: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ message: string }> } } }, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new DomainError(
      400,
      'VALIDATION_ERROR',
      parsed.error?.issues[0]?.message ?? 'Données invalides.',
      parsed.error?.issues,
    );
  }
  return parsed.data as T;
}

async function getSettings(): Promise<AppSettingsDTO> {
  const [rej, comp] = await Promise.all([
    AppSettingModel.findById('ENABLE_REJECTION').lean(),
    AppSettingModel.findById('ENABLE_STUDENT_COMPLEMENT').lean(),
  ]);
  return {
    ENABLE_REJECTION: typeof rej?.value === 'boolean' ? rej.value : false,
    ENABLE_STUDENT_COMPLEMENT: typeof comp?.value === 'boolean' ? comp.value : true,
  };
}

async function generateReference(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await RequestModel.countDocuments();
  let seq = count + 101;
  while (true) {
    const ref = `REQ-${year}-${String(seq).padStart(6, '0')}`;
    const existing = await RequestModel.exists({ reference: ref });
    if (!existing) return ref;
    seq += 1;
  }
}

async function notifyUsers(
  userIds: string[],
  payload: {
    type: string;
    title: string;
    body: string;
    requestId?: string | null;
    conversationId?: string | null;
  },
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (!uniqueIds.length) return;
  await NotificationModel.insertMany(
    uniqueIds.map((userId) => ({
      _id: crypto.randomUUID(),
      userId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      requestId: payload.requestId ?? null,
      conversationId: payload.conversationId ?? null,
      readAt: null,
    })),
  );
}

async function notifyEntityStaff(
  entityId: string,
  payload: {
    type: string;
    title: string;
    body: string;
    requestId?: string | null;
    excludeUserId?: string;
  },
): Promise<void> {
  const staff = await UserModel.find({
    entityId,
    kind: { $in: ['ENTITY_ADMIN', 'SUBCONTRACTOR'] },
    isActive: true,
  })
    .select('_id')
    .lean();
  const ids = staff.map((s) => String(s._id)).filter((id) => id !== payload.excludeUserId);
  await notifyUsers(ids, payload);
}

async function writeEvent(params: {
  requestId: string;
  actorId: string;
  eventType: string;
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  comment?: string | null;
  payload?: Record<string, unknown> | null;
}): Promise<void> {
  await RequestEventModel.create({
    _id: crypto.randomUUID(),
    requestId: params.requestId,
    actorId: params.actorId,
    eventType: params.eventType,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    comment: params.comment ?? null,
    payload: params.payload ?? null,
  });
}

async function hydrateRequests(docs: Array<Record<string, unknown>>) {
  if (!docs.length) return [];
  const reqIds = docs.map((d) => String(d._id));
  const studentIds = Array.from(new Set(docs.map((d) => String(d.studentId))));
  const entityIds = Array.from(
    new Set(docs.flatMap((d) => [String(d.departmentId), String(d.currentEntityId)])),
  );
  const typeIds = Array.from(new Set(docs.map((d) => String(d.typeId))));
  const assigneeIds = Array.from(
    new Set(docs.map((d) => (d.assigneeId ? String(d.assigneeId) : null)).filter(Boolean) as string[]),
  );

  const [students, entities, types, assignees, pendingTransfers, overdueVerifs, attCounts] =
    await Promise.all([
      UserModel.find({ _id: { $in: studentIds } }).lean(),
      EntityModel.find({ _id: { $in: entityIds } }).lean(),
      RequestTypeModel.find({ _id: { $in: typeIds } }).lean(),
      assigneeIds.length ? UserModel.find({ _id: { $in: assigneeIds } }).lean() : [],
      TransferModel.find({ requestId: { $in: reqIds }, status: 'PENDING' }).select('requestId').lean(),
      VerificationModel.find({
        requestId: { $in: reqIds },
        status: 'PENDING',
        dueDate: { $lt: new Date() },
      })
        .select('requestId')
        .lean(),
      AttachmentModel.aggregate([
        { $match: { requestId: { $in: reqIds } } },
        { $group: { _id: '$requestId', count: { $sum: 1 } } },
      ]),
    ]);

  const studentRegIds = students
    .map((s) => s.studentRegistryId)
    .filter(Boolean) as string[];
  const regs = studentRegIds.length
    ? await StudentRegistryModel.find({ _id: { $in: studentRegIds } }).lean()
    : [];
  const progIds = Array.from(new Set(regs.map((r) => String(r.programId))));
  const progs = progIds.length ? await ProgramModel.find({ _id: { $in: progIds } }).lean() : [];

  const studentMap = new Map(students.map((s) => [String(s._id), s]));
  const regMap = new Map(regs.map((r) => [String(r._id), r]));
  const progMap = new Map(progs.map((p) => [String(p._id), p]));
  const entityMap = new Map(entities.map((e) => [String(e._id), e]));
  const typeMap = new Map(types.map((t) => [String(t._id), t]));
  const assigneeMap = new Map(assignees.map((a) => [String(a._id), a]));
  const pendingTrfSet = new Set(pendingTransfers.map((t) => String(t.requestId)));
  const overdueSet = new Set(overdueVerifs.map((v) => String(v.requestId)));
  const attCountMap = new Map(attCounts.map((c: { _id: string; count: number }) => [String(c._id), c.count]));

  return docs.map((d) => {
    const id = String(d._id);
    const student = studentMap.get(String(d.studentId));
    const reg = student?.studentRegistryId ? regMap.get(String(student.studentRegistryId)) : null;
    const prog = reg?.programId ? progMap.get(String(reg.programId)) : null;
    const dept = entityMap.get(String(d.departmentId));
    const curr = entityMap.get(String(d.currentEntityId));
    const type = typeMap.get(String(d.typeId));
    const assignee = d.assigneeId ? assigneeMap.get(String(d.assigneeId)) : null;

    return {
      id,
      reference: String(d.reference),
      studentId: String(d.studentId),
      studentName: student?.displayName ?? 'Étudiant',
      studentMatricule: reg?.matricule ?? '',
      departmentId: String(d.departmentId),
      departmentName: dept?.name ?? '',
      programName: prog?.name ?? '',
      typeId: String(d.typeId),
      typeCode: (type?.code ?? 'R6') as RequestTypeCode,
      typeLabelFr: type?.labelFr ?? '',
      subject: String(d.subject),
      description: String(d.description),
      details: (d.details as Record<string, unknown>) ?? {},
      status: d.status as RequestStatus,
      previousStatus: (d.previousStatus as RequestStatus | null) ?? null,
      currentEntityId: String(d.currentEntityId),
      currentEntityName: curr?.name ?? '',
      currentEntityKind: (curr?.kind ?? 'DEPARTMENT') as EntityDTO['kind'],
      assigneeId: d.assigneeId ? String(d.assigneeId) : null,
      assigneeName: assignee?.displayName ?? null,
      validationRequired: Boolean(d.validationRequired),
      validatedBy: d.validatedBy ? String(d.validatedBy) : null,
      validatedAt: d.validatedAt ? new Date(d.validatedAt as string).toISOString() : null,
      responseText: (d.responseText as string | null) ?? null,
      rejectionReason: (d.rejectionReason as string | null) ?? null,
      closedAt: d.closedAt ? new Date(d.closedAt as string).toISOString() : null,
      hasPendingTransfer: pendingTrfSet.has(id),
      hasOverdueVerification: overdueSet.has(id),
      attachmentCount: attCountMap.get(id) ?? 0,
      createdAt: new Date(d.createdAt as string).toISOString(),
      updatedAt: new Date(d.updatedAt as string).toISOString(),
    };
  });
}

async function getTeacherVerificationRequestIds(teacherId: string): Promise<string[]> {
  const rows = await VerificationModel.find({ teacherId }).select('requestId').lean();
  return rows.map((r) => String(r.requestId));
}

export async function runOverdueVerificationReminderSweep(): Promise<number> {
  if (mongoose.connection.readyState !== 1) return 0;
  const overdue = await VerificationModel.find({
    status: 'PENDING',
    dueDate: { $lt: new Date() },
    overdueNotifiedAt: null,
  }).lean();

  let count = 0;
  for (const v of overdue) {
    const reqDoc = await RequestModel.findById(v.requestId).select('reference').lean();
    const ref = reqDoc?.reference ?? 'requête';
    await notifyUsers([String(v.teacherId), String(v.requestedBy)], {
      type: 'VERIFICATION_OVERDUE',
      title: 'Vérification en retard',
      body: `La vérification liée à ${ref} a dépassé sa date limite.`,
      requestId: String(v.requestId),
    });
    await VerificationModel.updateOne(
      { _id: v._id },
      { $set: { overdueNotifiedAt: new Date() } },
    );
    count += 1;
  }
  return count;
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // Preview & SPA assets load inline fonts cleanly
      crossOriginEmbedderPolicy: false,
    }),
  );

  const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.run.app')) {
          callback(null, true);
          return;
        }
        callback(new DomainError(403, 'CORS_DENIED', 'Origine CORS refusée.'));
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.',
      },
    },
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: Number(process.env.MAX_UPLOAD_SIZE_MB || 5) * 1024 * 1024 || MAX_UPLOAD_BYTES },
    fileFilter(_req, file, cb) {
      if ((ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new DomainError(400, 'INVALID_FILE_TYPE', 'Formats autorisés : PDF, JPG, PNG uniquement.'));
      }
    },
  });

  // OpenAPI Docs (available even when DB is offline)
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.get('/api/docs', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderDocsHtml());
  });

  // Health endpoint
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
      storageDriver: process.env.STORAGE_DRIVER || 'local',
    });
  });

  const api = express.Router();

  // Require MongoDB connection for /api/v1 data routes
  api.use((_req, _res, next) => {
    if (mongoose.connection.readyState !== 1) {
      next(
        new DomainError(
          503,
          'DB_NOT_CONFIGURED',
          'Base MongoDB non connectée. Configurez MONGODB_URI dans votre fichier .env ou utilisez VITE_DATA_MODE=mock pour l’aperçu.',
        ),
      );
      return;
    }
    next();
  });

  // CSRF Origin verification on cookie-authenticated mutations
  api.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.cookies?.[REFRESH_COOKIE_NAME]) {
      verifyCsrfOrigin(req, res, next);
      return;
    }
    next();
  });

  // ---------- AUTH ----------
  api.post(
    '/auth/login',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(loginSchema, req.body);
      const normalized = input.login.toLowerCase();
      const userDoc = await UserModel.findOne({ login: normalized }).lean();
      if (!userDoc || !userDoc.isActive) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Identifiant ou mot de passe incorrect.');
      }
      const ok = await verifyPassword(input.password, userDoc.passwordHash);
      if (!ok) {
        throw new DomainError(401, 'INVALID_CREDENTIALS', 'Identifiant ou mot de passe incorrect.');
      }
      await UserModel.updateOne({ _id: userDoc._id }, { $set: { lastLoginAt: new Date() } });
      const user = await hydrateUserDTO(userDoc as unknown as Parameters<typeof hydrateUserDTO>[0]);
      const accessToken = signAccessToken({ sub: user.id, kind: user.kind, entityId: user.entityId });
      const refreshToken = signRefreshToken(user.id);
      await persistRefreshToken(user.id, refreshToken);
      setRefreshCookie(res, refreshToken);
      res.json({ accessToken, user });
    }),
  );

  api.post(
    '/auth/activate-student',
    loginLimiter,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(activateStudentSchema, req.body);
      const matricule = input.matricule.toUpperCase();
      const reg = await StudentRegistryModel.findOne({ matricule }).lean();
      if (!reg) {
        throw new DomainError(
          404,
          'MATRICULE_NOT_FOUND',
          'Matricule introuvable dans la base étudiante. Contactez la Cellule informatique.',
        );
      }
      if (reg.isActivated) {
        throw new DomainError(409, 'ALREADY_ACTIVATED', 'Ce compte étudiant est déjà activé.');
      }
      const passwordHash = await hashPassword(input.password);
      const userId = crypto.randomUUID();
      await UserModel.create({
        _id: userId,
        kind: 'STUDENT',
        login: matricule.toLowerCase(),
        passwordHash,
        displayName: `${reg.firstName} ${reg.lastName}`,
        entityId: reg.departmentId,
        studentRegistryId: reg._id,
        jobTitle: 'Étudiant',
        isActive: true,
        lastLoginAt: new Date(),
      });
      await StudentRegistryModel.updateOne({ _id: reg._id }, { $set: { isActivated: true } });

      const userDoc = await UserModel.findById(userId).lean();
      const user = await hydrateUserDTO(userDoc as unknown as Parameters<typeof hydrateUserDTO>[0]);
      const accessToken = signAccessToken({ sub: user.id, kind: user.kind, entityId: user.entityId });
      const refreshToken = signRefreshToken(user.id);
      await persistRefreshToken(user.id, refreshToken);
      setRefreshCookie(res, refreshToken);
      res.status(201).json({ accessToken, user });
    }),
  );

  api.post(
    '/auth/refresh',
    asyncHandler(async (req, res) => {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      if (!rawToken) {
        throw new DomainError(401, 'NO_REFRESH_TOKEN', 'Session expirée.');
      }
      let payload: { sub: string };
      try {
        payload = verifyRefreshToken(rawToken);
      } catch {
        clearRefreshCookie(res);
        throw new DomainError(401, 'INVALID_REFRESH_TOKEN', 'Session expirée.');
      }
      const tokenDoc = await RefreshTokenModel.findOne({
        tokenHash: hashToken(rawToken),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      }).lean();
      if (!tokenDoc) {
        clearRefreshCookie(res);
        throw new DomainError(401, 'REFRESH_REVOKED', 'Session révoquée.');
      }
      const userDoc = await UserModel.findById(payload.sub).lean();
      if (!userDoc || !userDoc.isActive) {
        clearRefreshCookie(res);
        throw new DomainError(401, 'UNAUTHORIZED', 'Compte inactif.');
      }
      await RefreshTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { revokedAt: new Date() } });
      const nextRefresh = signRefreshToken(String(userDoc._id));
      await persistRefreshToken(String(userDoc._id), nextRefresh);
      setRefreshCookie(res, nextRefresh);
      const user = await hydrateUserDTO(userDoc as unknown as Parameters<typeof hydrateUserDTO>[0]);
      const accessToken = signAccessToken({ sub: user.id, kind: user.kind, entityId: user.entityId });
      res.json({ accessToken, user });
    }),
  );

  api.post(
    '/auth/logout',
    asyncHandler(async (req, res) => {
      const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
      if (rawToken) {
        await RefreshTokenModel.updateOne(
          { tokenHash: hashToken(rawToken) },
          { $set: { revokedAt: new Date() } },
        );
      }
      clearRefreshCookie(res);
      res.json({ ok: true });
    }),
  );

  api.get(
    '/auth/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ user: req.user });
    }),
  );

  api.post(
    '/auth/change-password',
    requireAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(changePasswordSchema, req.body);
      const userDoc = await UserModel.findById(req.user!.id).lean();
      if (!userDoc) throw new DomainError(404, 'USER_NOT_FOUND', 'Utilisateur introuvable.');
      const valid = await verifyPassword(input.currentPassword, userDoc.passwordHash);
      if (!valid) throw new DomainError(400, 'WRONG_PASSWORD', 'Mot de passe actuel incorrect.');
      const passwordHash = await hashPassword(input.newPassword);
      await UserModel.updateOne({ _id: userDoc._id }, { $set: { passwordHash } });
      res.json({ ok: true });
    }),
  );

  // ---------- REFERENCE DATA & CONFIG ----------
  api.get(
    '/entities',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const rows = await EntityModel.find({ isActive: true }).sort({ kind: 1, name: 1 }).lean();
      res.json(
        rows.map((e) => ({
          id: String(e._id),
          kind: e.kind,
          name: e.name,
          code: e.code,
          isActive: e.isActive,
          createdAt: new Date(e.createdAt as string).toISOString(),
          updatedAt: new Date(e.updatedAt as string).toISOString(),
        })),
      );
    }),
  );

  api.get(
    '/programs',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const rows = await ProgramModel.find().sort({ name: 1 }).lean();
      res.json(
        rows.map((p) => ({
          id: String(p._id),
          name: p.name,
          departmentId: String(p.departmentId),
          createdAt: new Date(p.createdAt as string).toISOString(),
          updatedAt: new Date(p.updatedAt as string).toISOString(),
        })),
      );
    }),
  );

  api.get(
    '/request-types',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const [types, entities] = await Promise.all([
        RequestTypeModel.find().sort({ code: 1 }).lean(),
        EntityModel.find().lean(),
      ]);
      const entMap = new Map(entities.map((e) => [String(e._id), e.name]));
      res.json(
        types.map((t) => ({
          id: String(t._id),
          code: t.code,
          labelFr: t.labelFr,
          descriptionFr: t.descriptionFr,
          targetKind: t.targetKind,
          targetEntityId: t.targetEntityId ? String(t.targetEntityId) : null,
          targetEntityName:
            t.targetKind === 'DEPARTMENT_OF_STUDENT'
              ? 'Département de l’étudiant'
              : t.targetEntityId
                ? entMap.get(String(t.targetEntityId)) ?? null
                : null,
          requiresValidation: Boolean(t.requiresValidation),
          isActive: Boolean(t.isActive),
          createdAt: new Date(t.createdAt as string).toISOString(),
          updatedAt: new Date(t.updatedAt as string).toISOString(),
        })),
      );
    }),
  );

  api.patch(
    '/request-types/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      assertCan(req.user!, 'ROUTING_CONFIG_MANAGE');
      const input = parseOrThrow(patchRequestTypeSchema, req.body);
      const update: Record<string, unknown> = {};
      if (input.labelFr !== undefined) update.labelFr = input.labelFr;
      if (input.targetKind !== undefined) {
        update.targetKind = input.targetKind;
        if (input.targetKind === 'DEPARTMENT_OF_STUDENT') update.targetEntityId = null;
      }
      if (input.targetEntityId !== undefined) update.targetEntityId = input.targetEntityId;
      if (input.requiresValidation !== undefined) update.requiresValidation = input.requiresValidation;
      if (input.isActive !== undefined) update.isActive = input.isActive;

      const updated = await RequestTypeModel.findByIdAndUpdate(
        String(req.params.id),
        { $set: update },
        { new: true },
      ).lean();
      if (!updated) throw new DomainError(404, 'NOT_FOUND', 'Type de requête introuvable.');
      res.json({
        id: String(updated._id),
        code: updated.code,
        labelFr: updated.labelFr,
        descriptionFr: updated.descriptionFr,
        targetKind: updated.targetKind,
        targetEntityId: updated.targetEntityId,
        requiresValidation: updated.requiresValidation,
        isActive: updated.isActive,
      });
    }),
  );

  api.get(
    '/settings',
    requireAuth,
    asyncHandler(async (_req, res) => {
      res.json(await getSettings());
    }),
  );

  api.patch(
    '/settings',
    requireAuth,
    asyncHandler(async (req, res) => {
      assertCan(req.user!, 'SETTINGS_MANAGE');
      const input = parseOrThrow(patchSettingsSchema, req.body);
      if (input.ENABLE_REJECTION !== undefined) {
        await AppSettingModel.findByIdAndUpdate(
          'ENABLE_REJECTION',
          { $set: { value: input.ENABLE_REJECTION } },
          { upsert: true },
        );
      }
      if (input.ENABLE_STUDENT_COMPLEMENT !== undefined) {
        await AppSettingModel.findByIdAndUpdate(
          'ENABLE_STUDENT_COMPLEMENT',
          { $set: { value: input.ENABLE_STUDENT_COMPLEMENT } },
          { upsert: true },
        );
      }
      res.json(await getSettings());
    }),
  );

  // ---------- REQUESTS ----------
  api.post(
    '/requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'REQUEST_CREATE', {}, 'Seuls les étudiants peuvent créer des requêtes.');
      const input = parseOrThrow(createRequestSchema, req.body);

      const typeDoc = await RequestTypeModel.findById(input.typeId).lean();
      if (!typeDoc) throw new DomainError(404, 'TYPE_NOT_FOUND', 'Type de requête introuvable.');

      const detailCheck = validateRequestDetails(typeDoc.code as RequestTypeCode, input.details);
      if (!detailCheck.success) {
        throw new DomainError(400, 'INVALID_DETAILS', detailCheck.message, detailCheck.issues);
      }

      const entities = await EntityModel.find().lean();
      const targetEntityId = resolveInitialEntity(
        {
          code: typeDoc.code as RequestTypeCode,
          targetKind: typeDoc.targetKind as RequestTypeDTO['targetKind'],
          targetEntityId: typeDoc.targetEntityId ? String(typeDoc.targetEntityId) : null,
          isActive: Boolean(typeDoc.isActive),
        },
        user.entityId!,
        entities.map((e) => ({ id: String(e._id), kind: e.kind as EntityDTO['kind'], isActive: e.isActive })),
      );

      const reference = await generateReference();
      const requestId = crypto.randomUUID();
      const targetEntity = entities.find((e) => String(e._id) === targetEntityId);

      await RequestModel.create({
        _id: requestId,
        reference,
        studentId: user.id,
        departmentId: user.entityId!,
        typeId: String(typeDoc._id),
        subject: input.subject,
        description: input.description,
        details: detailCheck.data,
        status: 'ROUTED',
        currentEntityId: targetEntityId,
        assigneeId: null,
        validationRequired: Boolean(typeDoc.requiresValidation),
      });

      await writeEvent({
        requestId,
        actorId: user.id,
        eventType: 'REQUEST_CREATED',
        fromStatus: null,
        toStatus: 'SUBMITTED',
        comment: `Requête ${typeDoc.code} soumise par l’étudiant.`,
      });
      await writeEvent({
        requestId,
        actorId: user.id,
        eventType: 'REQUEST_ROUTED',
        fromStatus: 'SUBMITTED',
        toStatus: 'ROUTED',
        comment: `Orientée automatiquement vers ${targetEntity?.name ?? 'le service compétent'}.`,
      });
      await notifyEntityStaff(targetEntityId, {
        type: 'REQUEST_ROUTED',
        title: `Nouvelle requête ${typeDoc.code}`,
        body: `${reference} — ${input.subject}`,
        requestId,
      });

      const created = await RequestModel.findById(requestId).lean();
      const [hydrated] = await hydrateRequests([created as unknown as Record<string, unknown>]);
      res.status(201).json(hydrated);
    }),
  );

  api.get(
    '/requests',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const page = Math.max(1, Number(req.query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
      const filter: Record<string, unknown> = {};

      if (user.kind === 'STUDENT') {
        filter.studentId = user.id;
      } else if (user.kind === 'TEACHER') {
        const verReqIds = await getTeacherVerificationRequestIds(user.id);
        filter.$or = [{ assigneeId: user.id }, { _id: { $in: verReqIds } }];
      } else {
        filter.currentEntityId = user.entityId;
      }

      if (typeof req.query.status === 'string' && req.query.status) {
        filter.status = req.query.status;
      }
      if (typeof req.query.typeCode === 'string' && req.query.typeCode) {
        const t = await RequestTypeModel.findOne({ code: req.query.typeCode }).select('_id').lean();
        if (t) filter.typeId = String(t._id);
        else {
          res.json({ items: [], total: 0, page, pageSize, totalPages: 1 });
          return;
        }
      }
      if (req.query.assignee === 'me') {
        filter.assigneeId = user.id;
      } else if (req.query.assignee === 'unassigned') {
        filter.assigneeId = null;
      }
      if (typeof req.query.search === 'string' && req.query.search.trim()) {
        const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        const searchOr = [{ reference: regex }, { subject: regex }];
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
          delete filter.$or;
        } else {
          filter.$or = searchOr;
        }
      }

      const [total, docs] = await Promise.all([
        RequestModel.countDocuments(filter),
        RequestModel.find(filter)
          .sort({ updatedAt: -1 })
          .skip((page - 1) * pageSize)
          .limit(pageSize)
          .lean(),
      ]);

      const items = await hydrateRequests(docs as unknown as Array<Record<string, unknown>>);
      res.json({
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      });
    }),
  );

  api.get(
    '/requests/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_VIEW', {
        studentId: String(doc.studentId),
        departmentId: String(doc.departmentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const [hydrated] = await hydrateRequests([doc as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  // Atomic take charge (concurrency-safe via findOneAndUpdate condition)
  api.post(
    '/requests/:id/take',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_TAKE', {
        currentEntityId: String(doc.currentEntityId),
      });

      const settings = await getSettings();
      assertTransition(doc.status as RequestStatus, 'IN_PROGRESS', settings);

      const claimed = await RequestModel.findOneAndUpdate(
        {
          _id: String(req.params.id),
          currentEntityId: user.entityId,
          status: { $in: ['ROUTED', 'IN_PROGRESS'] },
          assigneeId: null,
        },
        { $set: { assigneeId: user.id, status: 'IN_PROGRESS' } },
        { new: true },
      ).lean();

      if (!claimed) {
        throw new DomainError(
          409,
          'ALREADY_ASSIGNED',
          'Cette requête a déjà été prise en charge par un autre agent.',
        );
      }

      await writeEvent({
        requestId: String(claimed._id),
        actorId: user.id,
        eventType: 'REQUEST_TAKEN',
        fromStatus: doc.status as RequestStatus,
        toStatus: 'IN_PROGRESS',
        comment: `Prise en charge par ${user.displayName}.`,
      });
      await notifyUsers([String(claimed.studentId)], {
        type: 'REQUEST_ASSIGNED',
        title: 'Requête prise en charge',
        body: `Votre requête ${claimed.reference} est en cours de traitement.`,
        requestId: String(claimed._id),
      });

      const [hydrated] = await hydrateRequests([claimed as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  api.post(
    '/requests/:id/respond',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(respondRequestSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const typeDoc = await RequestTypeModel.findById(doc.typeId).lean();
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_RESPOND', {
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        typeCode: typeDoc?.code,
        hasTeacherVerification: verExists,
      });

      const settings = await getSettings();

      if (input.submitForValidation) {
        assertTransition(doc.status as RequestStatus, 'IN_VALIDATION', settings);
        const adminEntity = await EntityModel.findOne({ kind: 'ADMINISTRATION', isActive: true }).lean();
        if (!adminEntity) {
          throw new DomainError(500, 'ADMIN_ENTITY_MISSING', 'Service Administration introuvable.');
        }
        const updated = await RequestModel.findByIdAndUpdate(
          doc._id,
          {
            $set: {
              status: 'IN_VALIDATION',
              responseText: input.responseText,
              currentEntityId: String(adminEntity._id),
              assigneeId: null,
            },
          },
          { new: true },
        ).lean();
        await writeEvent({
          requestId: String(doc._id),
          actorId: user.id,
          eventType: 'SENT_FOR_VALIDATION',
          fromStatus: doc.status as RequestStatus,
          toStatus: 'IN_VALIDATION',
          comment: 'Soumise à la validation de l’Administration.',
        });
        await notifyEntityStaff(String(adminEntity._id), {
          type: 'REQUEST_STATUS',
          title: 'Validation requise',
          body: `${doc.reference} attend la validation de l’Administration.`,
          requestId: String(doc._id),
        });
        const [hydrated] = await hydrateRequests([updated as unknown as Record<string, unknown>]);
        res.json(hydrated);
        return;
      }

      assertCanMarkProcessed({
        validationRequired: Boolean(doc.validationRequired),
        validatedAt: doc.validatedAt ? new Date(doc.validatedAt).toISOString() : null,
      });
      assertTransition(doc.status as RequestStatus, 'PROCESSED', settings);

      const updated = await RequestModel.findByIdAndUpdate(
        doc._id,
        { $set: { status: 'PROCESSED', responseText: input.responseText } },
        { new: true },
      ).lean();
      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: 'REQUEST_PROCESSED',
        fromStatus: doc.status as RequestStatus,
        toStatus: 'PROCESSED',
        comment: 'Réponse finale enregistrée.',
      });
      await notifyUsers([String(doc.studentId)], {
        type: 'REQUEST_STATUS',
        title: 'Requête traitée',
        body: `Une réponse a été enregistrée pour ${doc.reference}.`,
        requestId: String(doc._id),
      });
      const [hydrated] = await hydrateRequests([updated as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  api.post(
    '/requests/:id/validate',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'REQUEST_VALIDATE', {}, "Seule l'Administration peut valider une requête.");
      const input = parseOrThrow(validateRequestSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const settings = await getSettings();

      const nextStatus: RequestStatus = input.approved ? 'PROCESSED' : 'IN_PROGRESS';
      assertTransition(doc.status as RequestStatus, nextStatus, settings);

      const updated = await RequestModel.findByIdAndUpdate(
        doc._id,
        {
          $set: {
            status: nextStatus,
            validatedBy: input.approved ? user.id : null,
            validatedAt: input.approved ? new Date() : null,
          },
        },
        { new: true },
      ).lean();

      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: input.approved ? 'REQUEST_VALIDATED' : 'VALIDATION_RETURNED',
        fromStatus: doc.status as RequestStatus,
        toStatus: nextStatus,
        comment: input.comment ?? (input.approved ? 'Validée par l’Administration.' : 'Renvoyée en cours de traitement.'),
      });
      await notifyUsers([String(doc.studentId)], {
        type: 'REQUEST_STATUS',
        title: input.approved ? 'Requête validée' : 'Complément de traitement',
        body: `${doc.reference} — ${input.approved ? 'validée par l’Administration' : 'retournée pour ajustement'}.`,
        requestId: String(doc._id),
      });
      const [hydrated] = await hydrateRequests([updated as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  api.post(
    '/requests/:id/reject',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(rejectRequestSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_REJECT', { currentEntityId: String(doc.currentEntityId) });
      const settings = await getSettings();
      assertTransition(doc.status as RequestStatus, 'REJECTED', settings);

      const updated = await RequestModel.findByIdAndUpdate(
        doc._id,
        { $set: { status: 'REJECTED', rejectionReason: input.reason, closedAt: new Date() } },
        { new: true },
      ).lean();
      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: 'REQUEST_REJECTED',
        fromStatus: doc.status as RequestStatus,
        toStatus: 'REJECTED',
        comment: input.reason,
      });
      await notifyUsers([String(doc.studentId)], {
        type: 'REQUEST_STATUS',
        title: 'Requête rejetée',
        body: `${doc.reference} a été rejetée : ${input.reason}`,
        requestId: String(doc._id),
      });
      const [hydrated] = await hydrateRequests([updated as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  api.post(
    '/requests/:id/close',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(closeRequestSchema, req.body ?? {});
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const typeDoc = await RequestTypeModel.findById(doc.typeId).lean();
      assertCan(user, 'REQUEST_CLOSE', {
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        typeCode: typeDoc?.code,
      });
      const settings = await getSettings();
      assertTransition(doc.status as RequestStatus, 'CLOSED', settings);

      const finalResponse = input.responseText || doc.responseText || 'Requête clôturée.';
      const updated = await RequestModel.findByIdAndUpdate(
        doc._id,
        { $set: { status: 'CLOSED', responseText: finalResponse, closedAt: new Date() } },
        { new: true },
      ).lean();
      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: 'REQUEST_CLOSED',
        fromStatus: doc.status as RequestStatus,
        toStatus: 'CLOSED',
        comment: 'Requête clôturée et réponse transmise à l’étudiant.',
      });
      await notifyUsers([String(doc.studentId)], {
        type: 'REQUEST_STATUS',
        title: 'Requête clôturée',
        body: `Votre requête ${doc.reference} est clôturée. Consultez la réponse.`,
        requestId: String(doc._id),
      });
      const [hydrated] = await hydrateRequests([updated as unknown as Record<string, unknown>]);
      res.json(hydrated);
    }),
  );

  api.get(
    '/requests/:id/events',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_VIEW', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const events = await RequestEventModel.find({ requestId: doc._id }).sort({ createdAt: 1 }).lean();
      const actorIds = Array.from(new Set(events.map((e) => String(e.actorId))));
      const actors = await UserModel.find({ _id: { $in: actorIds } }).lean();
      const actorMap = new Map(actors.map((a) => [String(a._id), a]));

      res.json(
        events.map((e) => {
          const actor = actorMap.get(String(e.actorId));
          return {
            id: String(e._id),
            requestId: String(e.requestId),
            actorId: String(e.actorId),
            actorName: actor?.displayName ?? 'Système',
            actorRoleLabel: actor
              ? getRoleDisplayLabel({ kind: actor.kind as UserDTO['kind'], entityKind: null })
              : 'Système',
            eventType: e.eventType,
            fromStatus: e.fromStatus,
            toStatus: e.toStatus,
            comment: e.comment,
            payload: e.payload ?? null,
            createdAt: new Date(e.createdAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  // ---------- ATTACHMENTS ----------
  api.get(
    '/requests/:id/attachments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_VIEW', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const filter: Record<string, unknown> = { requestId: doc._id };
      if (user.kind === 'STUDENT') filter.visibility = 'STUDENT';
      const rows = await AttachmentModel.find(filter).sort({ createdAt: -1 }).lean();
      const uploaders = await UserModel.find({
        _id: { $in: rows.map((r) => String(r.uploadedBy)) },
      }).lean();
      const uMap = new Map(uploaders.map((u) => [String(u._id), u.displayName]));
      res.json(
        rows.map((r) => ({
          id: String(r._id),
          requestId: String(r.requestId),
          uploadedBy: String(r.uploadedBy),
          uploadedByName: uMap.get(String(r.uploadedBy)) ?? 'Utilisateur',
          originalName: r.originalName,
          mimeType: r.mimeType,
          sizeBytes: r.sizeBytes,
          visibility: r.visibility,
          createdAt: new Date(r.createdAt as string).toISOString(),
        })),
      );
    }),
  );

  api.post(
    '/requests/:id/attachments',
    requireAuth,
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_ATTACHMENT_ADD', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
        isOpen: !['CLOSED', 'REJECTED'].includes(doc.status as string),
      });
      if (!req.file) throw new DomainError(400, 'FILE_REQUIRED', 'Aucun fichier reçu.');

      const visibility =
        user.kind === 'STUDENT'
          ? 'STUDENT'
          : req.body.visibility === 'INTERNAL'
            ? 'INTERNAL'
            : 'STUDENT';

      const driver = getStorageDriver();
      const saved = await driver.save(req.file.buffer, req.file.originalname, req.file.mimetype);
      const created = await AttachmentModel.create({
        _id: crypto.randomUUID(),
        requestId: String(doc._id),
        uploadedBy: user.id,
        originalName: req.file.originalname.slice(0, 180),
        storedPath: saved.storedPath,
        storageDriver: saved.driver,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        visibility,
      });

      res.status(201).json({
        id: String(created._id),
        requestId: String(created.requestId),
        uploadedBy: user.id,
        uploadedByName: user.displayName,
        originalName: created.originalName,
        mimeType: created.mimeType,
        sizeBytes: created.sizeBytes,
        visibility: created.visibility,
        createdAt: new Date(created.createdAt as unknown as string).toISOString(),
      });
    }),
  );

  api.get(
    '/attachments/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const att = await AttachmentModel.findById(String(req.params.id)).lean();
      if (!att) throw new DomainError(404, 'FILE_NOT_FOUND', 'Pièce jointe introuvable.');
      const doc = await RequestModel.findById(att.requestId).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête associée introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_VIEW', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });
      if (att.visibility === 'INTERNAL' && !user.kind.match(/ADMIN|SUBCONTRACTOR|TEACHER/)) {
        throw new DomainError(403, 'FORBIDDEN', 'Accès interdit à une pièce interne.');
      }

      const driver = getStorageDriver(att.storageDriver as 'local' | 'gridfs');
      const stream = await driver.readStream(att.storedPath);
      const safeName = att.originalName.replace(/["\r\n]/g, '_');
      res.setHeader('Content-Type', att.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      stream.pipe(res);
    }),
  );

  // ---------- TRANSFERS ----------
  api.get(
    '/transfers',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      if (user.kind === 'STUDENT') {
        throw new DomainError(403, 'FORBIDDEN', 'Accès réservé aux acteurs internes.');
      }
      const filter =
        user.kind === 'TEACHER'
          ? { $or: [{ fromUserId: user.id }, { toUserId: user.id }] }
          : { $or: [{ fromEntityId: user.entityId }, { toEntityId: user.entityId }] };

      const rows = await TransferModel.find(filter).sort({ createdAt: -1 }).lean();
      const [reqs, entities, users, types] = await Promise.all([
        RequestModel.find({ _id: { $in: rows.map((r) => r.requestId) } }).lean(),
        EntityModel.find().lean(),
        UserModel.find().select('_id displayName').lean(),
        RequestTypeModel.find().lean(),
      ]);
      const reqMap = new Map(reqs.map((r) => [String(r._id), r]));
      const entMap = new Map(entities.map((e) => [String(e._id), e.name]));
      const uMap = new Map(users.map((u) => [String(u._id), u.displayName]));
      const tMap = new Map(types.map((t) => [String(t._id), t.code]));

      res.json(
        rows.map((r) => {
          const reqDoc = reqMap.get(String(r.requestId));
          return {
            id: String(r._id),
            requestId: String(r.requestId),
            requestReference: reqDoc?.reference ?? '',
            requestSubject: reqDoc?.subject ?? '',
            requestTypeCode: reqDoc ? tMap.get(String(reqDoc.typeId)) ?? 'R6' : 'R6',
            fromEntityId: String(r.fromEntityId),
            fromEntityName: entMap.get(String(r.fromEntityId)) ?? '',
            fromUserId: String(r.fromUserId),
            fromUserName: uMap.get(String(r.fromUserId)) ?? '',
            toEntityId: String(r.toEntityId),
            toEntityName: entMap.get(String(r.toEntityId)) ?? '',
            toUserId: r.toUserId ? String(r.toUserId) : null,
            toUserName: r.toUserId ? uMap.get(String(r.toUserId)) ?? null : null,
            reason: r.reason,
            status: r.status,
            resolutionReason: r.resolutionReason,
            resolvedBy: r.resolvedBy,
            resolvedByName: r.resolvedBy ? uMap.get(String(r.resolvedBy)) ?? null : null,
            resolvedAt: r.resolvedAt ? new Date(r.resolvedAt).toISOString() : null,
            createdAt: new Date(r.createdAt as string).toISOString(),
            updatedAt: new Date(r.updatedAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/requests/:id/transfers',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(createTransferSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_TRANSFER', {
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const targetEntity = await EntityModel.findById(input.toEntityId).lean();
      if (!targetEntity) throw new DomainError(404, 'ENTITY_NOT_FOUND', 'Service cible introuvable.');
      assertTransferTargetAllowed(user, {
        id: String(targetEntity._id),
        kind: targetEntity.kind as EntityDTO['kind'],
        isActive: targetEntity.isActive,
      });

      const settings = await getSettings();
      assertTransition(doc.status as RequestStatus, 'PENDING_TRANSFER', settings);

      const transferId = crypto.randomUUID();
      await TransferModel.create({
        _id: transferId,
        requestId: String(doc._id),
        fromEntityId: String(doc.currentEntityId),
        fromUserId: user.id,
        toEntityId: String(targetEntity._id),
        toUserId: input.toUserId ?? null,
        reason: input.reason,
        status: 'PENDING',
      });

      await RequestModel.updateOne(
        { _id: doc._id },
        { $set: { previousStatus: doc.status, status: 'PENDING_TRANSFER' } },
      );

      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: 'TRANSFER_REQUESTED',
        fromStatus: doc.status as RequestStatus,
        toStatus: 'PENDING_TRANSFER',
        comment: `Transfert demandé vers ${targetEntity.name} : ${input.reason}`,
      });

      if (input.toUserId) {
        await notifyUsers([input.toUserId], {
          type: 'TRANSFER_REQUESTED',
          title: 'Transfert en attente',
          body: `${doc.reference} vous a été proposée en transfert.`,
          requestId: String(doc._id),
        });
      } else {
        await notifyEntityStaff(String(targetEntity._id), {
          type: 'TRANSFER_REQUESTED',
          title: 'Transfert entrant en attente',
          body: `${doc.reference} — ${input.reason}`,
          requestId: String(doc._id),
        });
      }

      res.status(201).json({ id: transferId, status: 'PENDING' });
    }),
  );

  api.post(
    '/transfers/:id/accept',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const trf = await TransferModel.findById(String(req.params.id)).lean();
      if (!trf) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (trf.status !== 'PENDING') {
        throw new DomainError(409, 'TRANSFER_ALREADY_RESOLVED', 'Ce transfert a déjà été traité.');
      }
      const isRecipient =
        (trf.toUserId && String(trf.toUserId) === user.id) ||
        (!trf.toUserId && user.kind !== 'TEACHER' && user.entityId === String(trf.toEntityId));
      if (!isRecipient) {
        throw new DomainError(403, 'FORBIDDEN', 'Seul le destinataire peut accepter ce transfert.');
      }

      const nextStatus: RequestStatus = trf.toUserId ? 'IN_PROGRESS' : 'ROUTED';
      await TransferModel.updateOne(
        { _id: trf._id },
        { $set: { status: 'ACCEPTED', resolvedBy: user.id, resolvedAt: new Date() } },
      );
      const updatedReq = await RequestModel.findByIdAndUpdate(
        trf.requestId,
        {
          $set: {
            currentEntityId: String(trf.toEntityId),
            assigneeId: trf.toUserId ? String(trf.toUserId) : null,
            status: nextStatus,
            previousStatus: null,
          },
        },
        { new: true },
      ).lean();

      await writeEvent({
        requestId: String(trf.requestId),
        actorId: user.id,
        eventType: 'TRANSFER_ACCEPTED',
        fromStatus: 'PENDING_TRANSFER',
        toStatus: nextStatus,
        comment: `Transfert accepté par ${user.displayName}.`,
      });
      await notifyUsers([String(trf.fromUserId)], {
        type: 'TRANSFER_ACCEPTED',
        title: 'Transfert accepté',
        body: `Le transfert de ${updatedReq?.reference ?? ''} a été accepté par ${user.displayName}.`,
        requestId: String(trf.requestId),
      });

      res.json({ ok: true, status: 'ACCEPTED' });
    }),
  );

  api.post(
    '/transfers/:id/refuse',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(refuseTransferSchema, req.body);
      const trf = await TransferModel.findById(String(req.params.id)).lean();
      if (!trf) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (trf.status !== 'PENDING') {
        throw new DomainError(409, 'TRANSFER_ALREADY_RESOLVED', 'Ce transfert a déjà été traité.');
      }
      const isRecipient =
        (trf.toUserId && String(trf.toUserId) === user.id) ||
        (!trf.toUserId && user.kind !== 'TEACHER' && user.entityId === String(trf.toEntityId));
      if (!isRecipient) {
        throw new DomainError(403, 'FORBIDDEN', 'Seul le destinataire peut refuser ce transfert.');
      }

      const reqDoc = await RequestModel.findById(trf.requestId).lean();
      const restoredStatus = (reqDoc?.previousStatus as RequestStatus) || 'IN_PROGRESS';

      await TransferModel.updateOne(
        { _id: trf._id },
        {
          $set: {
            status: 'REFUSED',
            resolutionReason: input.reason,
            resolvedBy: user.id,
            resolvedAt: new Date(),
          },
        },
      );
      await RequestModel.updateOne(
        { _id: trf.requestId },
        { $set: { status: restoredStatus, previousStatus: null } },
      );

      await writeEvent({
        requestId: String(trf.requestId),
        actorId: user.id,
        eventType: 'TRANSFER_REFUSED',
        fromStatus: 'PENDING_TRANSFER',
        toStatus: restoredStatus,
        comment: `Transfert refusé : ${input.reason}`,
      });
      await notifyUsers([String(trf.fromUserId)], {
        type: 'TRANSFER_REFUSED',
        title: 'Transfert refusé',
        body: `${reqDoc?.reference ?? ''} refusé : ${input.reason}`,
        requestId: String(trf.requestId),
      });

      res.json({ ok: true, status: 'REFUSED' });
    }),
  );

  api.post(
    '/transfers/:id/cancel',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const trf = await TransferModel.findById(String(req.params.id)).lean();
      if (!trf) throw new DomainError(404, 'TRANSFER_NOT_FOUND', 'Transfert introuvable.');
      if (trf.status !== 'PENDING') {
        throw new DomainError(409, 'TRANSFER_ALREADY_RESOLVED', 'Ce transfert a déjà été traité.');
      }
      if (String(trf.fromUserId) !== user.id) {
        throw new DomainError(403, 'FORBIDDEN', 'Seul l’expéditeur peut annuler ce transfert.');
      }

      const reqDoc = await RequestModel.findById(trf.requestId).lean();
      const restoredStatus = (reqDoc?.previousStatus as RequestStatus) || 'IN_PROGRESS';

      await TransferModel.updateOne(
        { _id: trf._id },
        { $set: { status: 'CANCELLED', resolvedBy: user.id, resolvedAt: new Date() } },
      );
      await RequestModel.updateOne(
        { _id: trf.requestId },
        { $set: { status: restoredStatus, previousStatus: null } },
      );
      await writeEvent({
        requestId: String(trf.requestId),
        actorId: user.id,
        eventType: 'TRANSFER_CANCELLED',
        fromStatus: 'PENDING_TRANSFER',
        toStatus: restoredStatus,
        comment: 'Transfert annulé par l’expéditeur.',
      });
      res.json({ ok: true, status: 'CANCELLED' });
    }),
  );

  // ---------- INTERNAL COMMENTS ----------
  api.get(
    '/requests/:id/comments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_COMMENT_INTERNAL', {
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const rows = await RequestCommentModel.find({ requestId: doc._id }).sort({ createdAt: 1 }).lean();
      const authors = await UserModel.find({ _id: { $in: rows.map((r) => r.authorId) } }).lean();
      const aMap = new Map(authors.map((a) => [String(a._id), a]));
      res.json(
        rows.map((r) => {
          const author = aMap.get(String(r.authorId));
          return {
            id: String(r._id),
            requestId: String(r.requestId),
            authorId: String(r.authorId),
            authorName: author?.displayName ?? 'Agent',
            authorRoleLabel: author
              ? getRoleDisplayLabel({ kind: author.kind as UserDTO['kind'], entityKind: null })
              : 'Service',
            body: r.body,
            createdAt: new Date(r.createdAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/requests/:id/comments',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(commentSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_COMMENT_INTERNAL', {
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const created = await RequestCommentModel.create({
        _id: crypto.randomUUID(),
        requestId: String(doc._id),
        authorId: user.id,
        body: input.body,
      });
      res.status(201).json({
        id: String(created._id),
        requestId: String(created.requestId),
        authorId: user.id,
        authorName: user.displayName,
        authorRoleLabel: getRoleDisplayLabel(user),
        body: created.body,
        createdAt: new Date(created.createdAt as unknown as string).toISOString(),
      });
    }),
  );

  // ---------- STUDENT MESSAGES (COMPLEMENT REPLIES) ----------
  api.get(
    '/requests/:id/student-messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      const verExists =
        user.kind === 'TEACHER'
          ? Boolean(await VerificationModel.exists({ requestId: doc._id, teacherId: user.id }))
          : false;
      assertCan(user, 'REQUEST_STUDENT_MESSAGE_VIEW', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        assigneeId: doc.assigneeId ? String(doc.assigneeId) : null,
        hasTeacherVerification: verExists,
      });

      const rows = await StudentMessageModel.find({ requestId: doc._id }).sort({ createdAt: 1 }).lean();
      const authors = await UserModel.find({ _id: { $in: rows.map((r) => r.authorId) } }).lean();
      const aMap = new Map(authors.map((a) => [String(a._id), a]));
      res.json(
        rows.map((r) => {
          const author = aMap.get(String(r.authorId));
          return {
            id: String(r._id),
            requestId: String(r.requestId),
            authorId: String(r.authorId),
            authorName: author?.displayName ?? 'Utilisateur',
            authorKind: (author?.kind ?? 'SUBCONTRACTOR') as UserDTO['kind'],
            body: r.body,
            direction: r.direction,
            createdAt: new Date(r.createdAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/requests/:id/student-messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const settings = await getSettings();
      if (!settings.ENABLE_STUDENT_COMPLEMENT) {
        throw new DomainError(
          409,
          'FEATURE_DISABLED',
          'Les échanges de complément étudiant sont désactivés.',
        );
      }
      const input = parseOrThrow(studentMessageSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'REQUEST_STUDENT_MESSAGE_SEND', {
        studentId: String(doc.studentId),
        currentEntityId: String(doc.currentEntityId),
        isOpen: !['CLOSED', 'REJECTED'].includes(doc.status as string),
      });

      const direction = user.kind === 'STUDENT' ? 'FROM_STUDENT' : 'TO_STUDENT';
      const created = await StudentMessageModel.create({
        _id: crypto.randomUUID(),
        requestId: String(doc._id),
        authorId: user.id,
        body: input.body,
        direction,
      });

      if (direction === 'TO_STUDENT' && input.requestComplement) {
        assertTransition(doc.status as RequestStatus, 'WAITING_STUDENT', settings);
        await RequestModel.updateOne({ _id: doc._id }, { $set: { status: 'WAITING_STUDENT' } });
        await writeEvent({
          requestId: String(doc._id),
          actorId: user.id,
          eventType: 'COMPLEMENT_REQUESTED',
          fromStatus: doc.status as RequestStatus,
          toStatus: 'WAITING_STUDENT',
          comment: 'Complément d’information demandé à l’étudiant.',
        });
        await notifyUsers([String(doc.studentId)], {
          type: 'COMPLEMENT_REQUESTED',
          title: 'Complément demandé',
          body: `${doc.reference} : un agent attend votre réponse.`,
          requestId: String(doc._id),
        });
      } else if (direction === 'FROM_STUDENT' && doc.status === 'WAITING_STUDENT') {
        await RequestModel.updateOne({ _id: doc._id }, { $set: { status: 'IN_PROGRESS' } });
        await writeEvent({
          requestId: String(doc._id),
          actorId: user.id,
          eventType: 'COMPLEMENT_REPLIED',
          fromStatus: 'WAITING_STUDENT',
          toStatus: 'IN_PROGRESS',
          comment: 'L’étudiant a répondu à la demande de complément.',
        });
        await notifyEntityStaff(String(doc.currentEntityId), {
          type: 'COMPLEMENT_REPLIED',
          title: 'Réponse de l’étudiant',
          body: `${doc.reference} — un complément a été transmis.`,
          requestId: String(doc._id),
        });
      }

      res.status(201).json({
        id: String(created._id),
        requestId: String(created.requestId),
        authorId: user.id,
        authorName: user.displayName,
        authorKind: user.kind,
        body: created.body,
        direction,
        createdAt: new Date(created.createdAt as unknown as string).toISOString(),
      });
    }),
  );

  // ---------- VERIFICATION REQUESTS (TEACHERS, MAINLY R3) ----------
  api.get(
    '/verifications',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'VERIFICATION_VIEW');
      const filter =
        user.kind === 'TEACHER'
          ? { teacherId: user.id }
          : { departmentId: user.entityId };
      const rows = await VerificationModel.find(filter).sort({ dueDate: 1 }).lean();
      const [reqs, users, entities, students] = await Promise.all([
        RequestModel.find({ _id: { $in: rows.map((r) => r.requestId) } }).lean(),
        UserModel.find().select('_id displayName studentRegistryId').lean(),
        EntityModel.find().select('_id name').lean(),
        StudentRegistryModel.find().select('_id matricule').lean(),
      ]);
      const reqMap = new Map(reqs.map((r) => [String(r._id), r]));
      const uMap = new Map(users.map((u) => [String(u._id), u]));
      const eMap = new Map(entities.map((e) => [String(e._id), e.name]));
      const sMap = new Map(students.map((s) => [String(s._id), s.matricule]));
      const now = Date.now();

      res.json(
        rows.map((v) => {
          const reqDoc = reqMap.get(String(v.requestId));
          const student = reqDoc ? uMap.get(String(reqDoc.studentId)) : null;
          const details = (reqDoc?.details as Record<string, unknown>) ?? {};
          const regId = student?.studentRegistryId ? String(student.studentRegistryId) : '';
          return {
            id: String(v._id),
            requestId: String(v.requestId),
            requestReference: reqDoc?.reference ?? '',
            requestSubject: reqDoc?.subject ?? '',
            studentName: student?.displayName ?? '',
            studentMatricule: regId ? sMap.get(regId) ?? '' : '',
            courseName: String(details.course ?? ''),
            markShown: typeof details.markShown === 'number' ? details.markShown : null,
            markClaimed: typeof details.markClaimed === 'number' ? details.markClaimed : null,
            requestedBy: String(v.requestedBy),
            requestedByName: uMap.get(String(v.requestedBy))?.displayName ?? '',
            departmentId: String(v.departmentId),
            departmentName: eMap.get(String(v.departmentId)) ?? '',
            teacherId: String(v.teacherId),
            teacherName: uMap.get(String(v.teacherId))?.displayName ?? '',
            question: v.question,
            dueDate: new Date(v.dueDate).toISOString(),
            status: v.status,
            outcome: v.outcome,
            proposedMark: v.proposedMark,
            justification: v.justification,
            answeredAt: v.answeredAt ? new Date(v.answeredAt).toISOString() : null,
            isOverdue: v.status === 'PENDING' && new Date(v.dueDate).getTime() < now,
            createdAt: new Date(v.createdAt as string).toISOString(),
            updatedAt: new Date(v.updatedAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/requests/:id/verifications',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(createVerificationSchema, req.body);
      const doc = await RequestModel.findById(String(req.params.id)).lean();
      if (!doc) throw new DomainError(404, 'REQUEST_NOT_FOUND', 'Requête introuvable.');
      assertCan(user, 'VERIFICATION_CREATE', { currentEntityId: String(doc.currentEntityId) });

      const teacher = await UserModel.findOne({
        _id: input.teacherId,
        kind: 'TEACHER',
        entityId: user.entityId,
        isActive: true,
      }).lean();
      if (!teacher) {
        throw new DomainError(404, 'TEACHER_NOT_FOUND', 'Enseignant introuvable dans votre département.');
      }

      const id = crypto.randomUUID();
      await VerificationModel.create({
        _id: id,
        requestId: String(doc._id),
        requestedBy: user.id,
        departmentId: user.entityId!,
        teacherId: String(teacher._id),
        question: input.question,
        dueDate: new Date(input.dueDate),
        status: 'PENDING',
      });

      await writeEvent({
        requestId: String(doc._id),
        actorId: user.id,
        eventType: 'VERIFICATION_REQUESTED',
        fromStatus: doc.status as RequestStatus,
        toStatus: doc.status as RequestStatus,
        comment: `Vérification demandée à ${teacher.displayName}.`,
      });
      await notifyUsers([String(teacher._id)], {
        type: 'VERIFICATION_REQUESTED',
        title: 'Nouvelle vérification demandée',
        body: `${doc.reference} — échéance le ${new Date(input.dueDate).toLocaleDateString('fr-FR')}.`,
        requestId: String(doc._id),
      });
      res.status(201).json({ id, status: 'PENDING' });
    }),
  );

  api.post(
    '/verifications/:id/answer',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const input = parseOrThrow(answerVerificationSchema, req.body);
      const ver = await VerificationModel.findById(String(req.params.id)).lean();
      if (!ver) throw new DomainError(404, 'VERIFICATION_NOT_FOUND', 'Vérification introuvable.');
      assertCan(user, 'VERIFICATION_ANSWER', { teacherId: String(ver.teacherId) });
      if (ver.status !== 'PENDING') {
        throw new DomainError(409, 'ALREADY_ANSWERED', 'Cette vérification a déjà été répondue.');
      }

      await VerificationModel.updateOne(
        { _id: ver._id },
        {
          $set: {
            status: 'ANSWERED',
            outcome: input.outcome,
            proposedMark: input.proposedMark,
            justification: input.justification,
            answeredAt: new Date(),
          },
        },
      );

      await writeEvent({
        requestId: String(ver.requestId),
        actorId: user.id,
        eventType: 'VERIFICATION_ANSWERED',
        fromStatus: null,
        toStatus: null,
        comment: `Réponse de ${user.displayName} : ${input.outcome === 'CONFIRMED' ? 'Note confirmée' : 'À corriger'}.`,
      });
      await notifyUsers([String(ver.requestedBy)], {
        type: 'VERIFICATION_ANSWERED',
        title: 'Vérification enseignante reçue',
        body: `${user.displayName} a répondu à la demande de vérification.`,
        requestId: String(ver.requestId),
      });

      res.json({ ok: true, status: 'ANSWERED' });
    }),
  );

  // ---------- MESSAGING ----------
  api.get(
    '/users/directory',
    requireAuth,
    asyncHandler(async (req, res) => {
      assertCan(req.user!, 'USERS_DIRECTORY_VIEW');
      const users = await UserModel.find({
        kind: { $in: ['ENTITY_ADMIN', 'SUBCONTRACTOR', 'TEACHER'] },
        isActive: true,
      })
        .sort({ displayName: 1 })
        .lean();
      const hydrated = await Promise.all(
        users.map((u) => hydrateUserDTO(u as unknown as Parameters<typeof hydrateUserDTO>[0])),
      );
      res.json(hydrated);
    }),
  );

  api.get(
    '/conversations',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'INTERNAL_MESSAGING');
      const memberships = await ConversationParticipantModel.find({ userId: user.id }).lean();
      const convIds = memberships.map((m) => String(m.conversationId));
      if (!convIds.length) {
        res.json([]);
        return;
      }
      const [convs, allParts, allMsgs, users, reqs] = await Promise.all([
        ConversationModel.find({ _id: { $in: convIds } }).sort({ updatedAt: -1 }).lean(),
        ConversationParticipantModel.find({ conversationId: { $in: convIds } }).lean(),
        MessageModel.find({ conversationId: { $in: convIds } }).sort({ createdAt: -1 }).lean(),
        UserModel.find().select('_id displayName kind entityId').lean(),
        RequestModel.find().select('_id reference').lean(),
      ]);
      const entities = await EntityModel.find().select('_id name').lean();
      const eMap = new Map(entities.map((e) => [String(e._id), e.name]));
      const uMap = new Map(users.map((u) => [String(u._id), u]));
      const rMap = new Map(reqs.map((r) => [String(r._id), r.reference]));
      const myReadMap = new Map(memberships.map((m) => [String(m.conversationId), m.lastReadAt]));

      res.json(
        convs.map((c) => {
          const cid = String(c._id);
          const parts = allParts
            .filter((p) => String(p.conversationId) === cid)
            .map((p) => {
              const u = uMap.get(String(p.userId));
              return {
                userId: String(p.userId),
                displayName: u?.displayName ?? 'Utilisateur',
                entityName: u?.entityId ? eMap.get(String(u.entityId)) ?? null : null,
                kind: (u?.kind ?? 'SUBCONTRACTOR') as UserDTO['kind'],
              };
            });
          const msgs = allMsgs.filter((m) => String(m.conversationId) === cid);
          const last = msgs[0];
          const lastRead = myReadMap.get(cid);
          const unreadCount = msgs.filter(
            (m) =>
              String(m.senderId) !== user.id &&
              (!lastRead || new Date(m.createdAt as string).getTime() > new Date(lastRead).getTime()),
          ).length;

          return {
            id: cid,
            subject: c.subject,
            requestId: c.requestId ? String(c.requestId) : null,
            requestReference: c.requestId ? rMap.get(String(c.requestId)) ?? null : null,
            createdBy: String(c.createdBy),
            createdByName: uMap.get(String(c.createdBy))?.displayName ?? '',
            participants: parts,
            lastMessage: last
              ? {
                  body: last.body,
                  senderName: uMap.get(String(last.senderId))?.displayName ?? '',
                  createdAt: new Date(last.createdAt as string).toISOString(),
                }
              : null,
            unreadCount,
            createdAt: new Date(c.createdAt as string).toISOString(),
            updatedAt: new Date(c.updatedAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/conversations',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'INTERNAL_MESSAGING');
      const input = parseOrThrow(createConversationSchema, req.body);
      const participantIds = Array.from(new Set([user.id, ...input.participantIds]));
      const nonStudents = await UserModel.find({
        _id: { $in: participantIds },
        kind: { $ne: 'STUDENT' },
        isActive: true,
      }).select('_id').lean();
      if (nonStudents.length < 2) {
        throw new DomainError(400, 'INVALID_PARTICIPANTS', 'Sélectionnez au moins un interlocuteur interne.');
      }

      const convId = crypto.randomUUID();
      await ConversationModel.create({
        _id: convId,
        subject: input.subject,
        requestId: input.requestId ?? null,
        createdBy: user.id,
      });
      await ConversationParticipantModel.insertMany(
        nonStudents.map((u) => ({
          _id: crypto.randomUUID(),
          conversationId: convId,
          userId: String(u._id),
          lastReadAt: String(u._id) === user.id ? new Date() : null,
        })),
      );
      await MessageModel.create({
        _id: crypto.randomUUID(),
        conversationId: convId,
        senderId: user.id,
        body: input.body,
      });
      await notifyUsers(
        nonStudents.map((u) => String(u._id)).filter((id) => id !== user.id),
        {
          type: 'MESSAGE_RECEIVED',
          title: 'Nouveau message interne',
          body: `${user.displayName} : ${input.subject}`,
          requestId: input.requestId ?? null,
          conversationId: convId,
        },
      );
      res.status(201).json({ id: convId });
    }),
  );

  api.get(
    '/conversations/:id/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'INTERNAL_MESSAGING');
      const convId = String(req.params.id);
      const member = await ConversationParticipantModel.exists({ conversationId: convId, userId: user.id });
      if (!member) throw new DomainError(403, 'FORBIDDEN', 'Accès refusé à cette conversation.');
      const msgs = await MessageModel.find({ conversationId: convId }).sort({ createdAt: 1 }).lean();
      const users = await UserModel.find({ _id: { $in: msgs.map((m) => m.senderId) } }).lean();
      const entities = await EntityModel.find().select('_id name').lean();
      const eMap = new Map(entities.map((e) => [String(e._id), e.name]));
      const uMap = new Map(users.map((u) => [String(u._id), u]));

      res.json(
        msgs.map((m) => {
          const sender = uMap.get(String(m.senderId));
          return {
            id: String(m._id),
            conversationId: convId,
            senderId: String(m.senderId),
            senderName: sender?.displayName ?? '',
            senderEntityName: sender?.entityId ? eMap.get(String(sender.entityId)) ?? null : null,
            body: m.body,
            createdAt: new Date(m.createdAt as string).toISOString(),
          };
        }),
      );
    }),
  );

  api.post(
    '/conversations/:id/messages',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      assertCan(user, 'INTERNAL_MESSAGING');
      const input = parseOrThrow(sendMessageSchema, req.body);
      const convId = String(req.params.id);
      const member = await ConversationParticipantModel.exists({ conversationId: convId, userId: user.id });
      if (!member) throw new DomainError(403, 'FORBIDDEN', 'Accès refusé à cette conversation.');

      const msg = await MessageModel.create({
        _id: crypto.randomUUID(),
        conversationId: convId,
        senderId: user.id,
        body: input.body,
      });
      await ConversationModel.updateOne({ _id: convId }, { $set: { updatedAt: new Date() } });
      await ConversationParticipantModel.updateOne(
        { conversationId: convId, userId: user.id },
        { $set: { lastReadAt: new Date() } },
      );

      const others = await ConversationParticipantModel.find({
        conversationId: convId,
        userId: { $ne: user.id },
      })
        .select('userId')
        .lean();
      await notifyUsers(
        others.map((o) => String(o.userId)),
        {
          type: 'MESSAGE_RECEIVED',
          title: 'Nouveau message interne',
          body: `${user.displayName} : ${input.body.slice(0, 80)}`,
          conversationId: convId,
        },
      );

      res.status(201).json({
        id: String(msg._id),
        conversationId: convId,
        senderId: user.id,
        senderName: user.displayName,
        senderEntityName: user.entityName,
        body: msg.body,
        createdAt: new Date(msg.createdAt as unknown as string).toISOString(),
      });
    }),
  );

  api.post(
    '/conversations/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      await ConversationParticipantModel.updateOne(
        { conversationId: String(req.params.id), userId: user.id },
        { $set: { lastReadAt: new Date() } },
      );
      res.json({ ok: true });
    }),
  );

  // ---------- ACCOUNTS (SUBCONTRACTORS & TEACHERS) ----------
  api.get(
    '/entities/:id/subcontractors',
    requireAuth,
    asyncHandler(async (req, res) => {
      const entityId = String(req.params.id);
      assertCan(req.user!, 'SUBCONTRACTOR_MANAGE', { entityId });
      const rows = await UserModel.find({ entityId, kind: 'SUBCONTRACTOR' }).sort({ displayName: 1 }).lean();
      res.json(
        await Promise.all(
          rows.map((u) => hydrateUserDTO(u as unknown as Parameters<typeof hydrateUserDTO>[0])),
        ),
      );
    }),
  );

  api.post(
    '/entities/:id/subcontractors',
    requireAuth,
    asyncHandler(async (req, res) => {
      const entityId = String(req.params.id);
      assertCan(req.user!, 'SUBCONTRACTOR_MANAGE', { entityId });
      const input = parseOrThrow(createStaffAccountSchema, req.body);
      const exists = await UserModel.exists({ login: input.login.toLowerCase() });
      if (exists) throw new DomainError(409, 'LOGIN_EXISTS', 'Cet identifiant est déjà utilisé.');
      const id = crypto.randomUUID();
      await UserModel.create({
        _id: id,
        kind: 'SUBCONTRACTOR',
        login: input.login.toLowerCase(),
        passwordHash: await hashPassword(input.password),
        displayName: input.displayName,
        entityId,
        parentAdminId: req.user!.id,
        jobTitle: input.jobTitle || 'Agent sous-traitant',
        isActive: true,
      });
      const created = await UserModel.findById(id).lean();
      res.status(201).json(await hydrateUserDTO(created as unknown as Parameters<typeof hydrateUserDTO>[0]));
    }),
  );

  api.get(
    '/departments/:id/teachers',
    requireAuth,
    asyncHandler(async (req, res) => {
      const deptId = String(req.params.id);
      if (req.user!.kind === 'STUDENT' || req.user!.entityId !== deptId) {
        throw new DomainError(403, 'FORBIDDEN', 'Accès refusé aux enseignants de ce département.');
      }
      const rows = await UserModel.find({ entityId: deptId, kind: 'TEACHER' }).sort({ displayName: 1 }).lean();
      res.json(
        await Promise.all(
          rows.map((u) => hydrateUserDTO(u as unknown as Parameters<typeof hydrateUserDTO>[0])),
        ),
      );
    }),
  );

  api.post(
    '/departments/:id/teachers',
    requireAuth,
    asyncHandler(async (req, res) => {
      const deptId = String(req.params.id);
      assertCan(req.user!, 'TEACHER_MANAGE', { entityId: deptId });
      const input = parseOrThrow(createStaffAccountSchema, req.body);
      const exists = await UserModel.exists({ login: input.login.toLowerCase() });
      if (exists) throw new DomainError(409, 'LOGIN_EXISTS', 'Cet identifiant est déjà utilisé.');
      const id = crypto.randomUUID();
      await UserModel.create({
        _id: id,
        kind: 'TEACHER',
        login: input.login.toLowerCase(),
        passwordHash: await hashPassword(input.password),
        displayName: input.displayName,
        entityId: deptId,
        parentAdminId: req.user!.id,
        jobTitle: 'Enseignant',
        isActive: true,
      });
      const created = await UserModel.findById(id).lean();
      res.status(201).json(await hydrateUserDTO(created as unknown as Parameters<typeof hydrateUserDTO>[0]));
    }),
  );

  api.patch(
    '/users/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const targetId = String(req.params.id);
      const target = await UserModel.findById(targetId).lean();
      if (!target) throw new DomainError(404, 'USER_NOT_FOUND', 'Compte introuvable.');
      if (target.kind === 'TEACHER') {
        assertCan(req.user!, 'TEACHER_MANAGE', { entityId: String(target.entityId) });
      } else if (target.kind === 'SUBCONTRACTOR') {
        assertCan(req.user!, 'SUBCONTRACTOR_MANAGE', { entityId: String(target.entityId) });
      } else {
        throw new DomainError(403, 'FORBIDDEN', 'Modification de ce type de compte interdite.');
      }

      const input = parseOrThrow(patchUserSchema, req.body);
      const update: Record<string, unknown> = {};
      if (input.isActive !== undefined) update.isActive = input.isActive;
      if (input.displayName !== undefined) update.displayName = input.displayName;
      if (input.jobTitle !== undefined) update.jobTitle = input.jobTitle;
      if (input.resetPassword) update.passwordHash = await hashPassword(input.resetPassword);

      const updated = await UserModel.findByIdAndUpdate(targetId, { $set: update }, { new: true }).lean();
      res.json(await hydrateUserDTO(updated as unknown as Parameters<typeof hydrateUserDTO>[0]));
    }),
  );

  // ---------- STUDENT REGISTRY ----------
  api.get(
    '/student-registry',
    requireAuth,
    asyncHandler(async (req, res) => {
      assertCan(req.user!, 'REGISTRY_IMPORT');
      const [rows, entities, programs] = await Promise.all([
        StudentRegistryModel.find().sort({ matricule: 1 }).limit(500).lean(),
        EntityModel.find().lean(),
        ProgramModel.find().lean(),
      ]);
      const eMap = new Map(entities.map((e) => [String(e._id), e.name]));
      const pMap = new Map(programs.map((p) => [String(p._id), p.name]));
      res.json(
        rows.map((r) => ({
          id: String(r._id),
          matricule: r.matricule,
          lastName: r.lastName,
          firstName: r.firstName,
          birthDate: r.birthDate,
          departmentId: String(r.departmentId),
          departmentName: eMap.get(String(r.departmentId)) ?? '',
          programId: String(r.programId),
          programName: pMap.get(String(r.programId)) ?? '',
          academicYear: r.academicYear,
          isActivated: Boolean(r.isActivated),
          createdAt: new Date(r.createdAt as string).toISOString(),
          updatedAt: new Date(r.updatedAt as string).toISOString(),
        })),
      );
    }),
  );

  api.post(
    '/student-registry/import',
    requireAuth,
    asyncHandler(async (req, res) => {
      assertCan(req.user!, 'REGISTRY_IMPORT');
      const csvText = typeof req.body?.csv === 'string' ? req.body.csv : '';
      const parsed = parseStudentRegistryCsv(csvText);
      if (parsed.headerError) {
        throw new DomainError(400, 'INVALID_CSV', parsed.headerError);
      }

      const entities = await EntityModel.find({ kind: 'DEPARTMENT' }).lean();
      const deptByCode = new Map(entities.map((e) => [e.code.toUpperCase(), e]));
      const report = buildEmptyImportReport(parsed.rows.length);

      for (const row of parsed.rows) {
        if (row.error) {
          report.skipped += 1;
          report.errors.push({ row: row.rowNumber, matricule: row.matricule, message: row.error });
          continue;
        }
        const dept = deptByCode.get(row.departmentCode);
        if (!dept) {
          report.skipped += 1;
          report.errors.push({
            row: row.rowNumber,
            matricule: row.matricule,
            message: `Code département inconnu : ${row.departmentCode}.`,
          });
          continue;
        }
        let prog = await ProgramModel.findOne({ departmentId: dept._id, name: row.programName }).lean();
        if (!prog) {
          const newProg = await ProgramModel.create({
            _id: crypto.randomUUID(),
            departmentId: String(dept._id),
            name: row.programName,
          });
          prog = { _id: newProg._id, departmentId: String(dept._id), name: row.programName } as typeof prog;
        }
        const existing = await StudentRegistryModel.findOne({ matricule: row.matricule }).lean();
        if (existing) {
          await StudentRegistryModel.updateOne(
            { _id: existing._id },
            {
              $set: {
                lastName: row.lastName,
                firstName: row.firstName,
                birthDate: row.birthDate,
                departmentId: String(dept._id),
                programId: String(prog!._id),
                academicYear: row.academicYear,
              },
            },
          );
          report.updated += 1;
        } else {
          await StudentRegistryModel.create({
            _id: crypto.randomUUID(),
            matricule: row.matricule,
            lastName: row.lastName,
            firstName: row.firstName,
            birthDate: row.birthDate,
            departmentId: String(dept._id),
            programId: String(prog!._id),
            academicYear: row.academicYear,
            isActivated: false,
          });
          report.imported += 1;
        }
      }

      res.json(report);
    }),
  );

  // ---------- DASHBOARD STATS ----------
  api.get(
    '/stats/overview',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = req.user!;
      const reqFilter: Record<string, unknown> =
        user.kind === 'STUDENT'
          ? { studentId: user.id }
          : user.kind === 'TEACHER'
            ? { $or: [{ assigneeId: user.id }, { _id: { $in: await getTeacherVerificationRequestIds(user.id) } }] }
            : { currentEntityId: user.entityId };

      const [reqs, types, unreadNotifications, pendingTransfersIncoming, overdueVerifications] =
        await Promise.all([
          RequestModel.find(reqFilter).lean(),
          RequestTypeModel.find().sort({ code: 1 }).lean(),
          NotificationModel.countDocuments({ userId: user.id, readAt: null }),
          user.kind === 'STUDENT'
            ? 0
            : TransferModel.countDocuments({
                status: 'PENDING',
                $or:
                  user.kind === 'TEACHER'
                    ? [{ toUserId: user.id }]
                    : [{ toEntityId: user.entityId, toUserId: null }, { toUserId: user.id }],
              }),
          user.kind === 'TEACHER'
            ? VerificationModel.countDocuments({
                teacherId: user.id,
                status: 'PENDING',
                dueDate: { $lt: new Date() },
              })
            : user.entityKind === 'DEPARTMENT'
              ? VerificationModel.countDocuments({
                  departmentId: user.entityId,
                  status: 'PENDING',
                  dueDate: { $lt: new Date() },
                })
              : 0,
        ]);

      const byStatus: Record<RequestStatus, number> = {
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
      const countByType = new Map<string, number>();
      let durationSum = 0;
      let durationCount = 0;
      let waitingForMe = 0;

      for (const r of reqs) {
        byStatus[r.status as RequestStatus] = (byStatus[r.status as RequestStatus] ?? 0) + 1;
        countByType.set(String(r.typeId), (countByType.get(String(r.typeId)) ?? 0) + 1);
        if (r.closedAt && r.createdAt) {
          durationSum += new Date(r.closedAt).getTime() - new Date(r.createdAt as string).getTime();
          durationCount += 1;
        }
        if (user.kind === 'STUDENT' && r.status === 'WAITING_STUDENT') waitingForMe += 1;
        if (user.kind !== 'STUDENT' && String(r.assigneeId) === user.id && r.status === 'IN_PROGRESS') {
          waitingForMe += 1;
        }
      }

      res.json({
        total: reqs.length,
        byStatus,
        byType: types.map((t) => ({
          code: t.code,
          labelFr: t.labelFr,
          count: countByType.get(String(t._id)) ?? 0,
        })),
        avgProcessingHours:
          durationCount > 0 ? Math.round((durationSum / durationCount / 3600000) * 10) / 10 : null,
        overdueVerifications,
        waitingForMe,
        pendingTransfersIncoming,
        unreadNotifications,
      });
    }),
  );

  // ---------- NOTIFICATIONS ----------
  api.get(
    '/notifications',
    requireAuth,
    asyncHandler(async (req, res) => {
      const rows = await NotificationModel.find({ userId: req.user!.id })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      res.json(
        rows.map((n) => ({
          id: String(n._id),
          userId: String(n.userId),
          type: n.type,
          title: n.title,
          body: n.body,
          requestId: n.requestId ? String(n.requestId) : null,
          conversationId: n.conversationId ? String(n.conversationId) : null,
          readAt: n.readAt ? new Date(n.readAt).toISOString() : null,
          createdAt: new Date(n.createdAt as string).toISOString(),
        })),
      );
    }),
  );

  api.post(
    '/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      await NotificationModel.updateOne(
        { _id: String(req.params.id), userId: req.user!.id },
        { $set: { readAt: new Date() } },
      );
      res.json({ ok: true });
    }),
  );

  api.post(
    '/notifications/read-all',
    requireAuth,
    asyncHandler(async (req, res) => {
      await NotificationModel.updateMany(
        { userId: req.user!.id, readAt: null },
        { $set: { readAt: new Date() } },
      );
      res.json({ ok: true });
    }),
  );

  app.use('/api/v1', api);

  // Consistent JSON error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof DomainError) {
      res.status(err.statusCode).json({
        error: { code: err.code, message: err.message, details: err.details },
      });
      return;
    }
    if (err instanceof multer.MulterError) {
      res.status(400).json({
        error: {
          code: 'UPLOAD_ERROR',
          message:
            err.code === 'LIMIT_FILE_SIZE'
              ? 'Fichier trop volumineux (maximum 5 Mo).'
              : 'Erreur lors du téléversement du fichier.',
        },
      });
      return;
    }
    console.error('[API Error]', err);
    res.status(500).json({
      error: { code: 'INTERNAL_ERROR', message: 'Une erreur serveur est survenue.' },
    });
  });

  return app;
}
