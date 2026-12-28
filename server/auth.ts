import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { DomainError, type UserDTO } from '../shared/domain/index.ts';
import { EntityModel, ProgramModel, RefreshTokenModel, StudentRegistryModel, UserModel } from './models.ts';

// Process-scoped random fallback when env secrets are unset (never hardcoded literals)
const FALLBACK_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
const FALLBACK_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');

const getAccessSecret = () => process.env.JWT_ACCESS_SECRET || FALLBACK_ACCESS_SECRET;
const getRefreshSecret = () => process.env.JWT_REFRESH_SECRET || FALLBACK_REFRESH_SECRET;

export const REFRESH_COOKIE_NAME = 'univreq_refresh';

export interface AccessTokenPayload {
  sub: string;
  kind: UserDTO['kind'];
  entityId: string | null;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function signAccessToken(payload: AccessTokenPayload): string {
  const expiresIn = (process.env.JWT_ACCESS_TTL || '15m') as jwt.SignOptions['expiresIn'];
  return jwt.sign(payload, getAccessSecret(), { expiresIn });
}

export function signRefreshToken(userId: string): string {
  const expiresIn = (process.env.JWT_REFRESH_TTL || '7d') as jwt.SignOptions['expiresIn'];
  return jwt.sign({ sub: userId, jti: crypto.randomUUID() }, getRefreshSecret(), { expiresIn });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, getAccessSecret()) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, getRefreshSecret()) as { sub: string };
}

export function setRefreshCookie(res: Response, token: string): void {
  const maxAgeSec = 7 * 24 * 60 * 60;
  const isSecure =
    process.env.NODE_ENV === 'production' || Boolean(process.env.APP_URL?.startsWith('https://'));
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
    'Path=/api/v1/auth',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  res.append('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
}

export async function persistRefreshToken(userId: string, token: string): Promise<void> {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await RefreshTokenModel.create({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
  });
}

export async function hydrateUserDTO(userDoc: {
  _id: string;
  kind: UserDTO['kind'];
  login: string;
  displayName: string;
  entityId: string | null;
  studentRegistryId: string | null;
  parentAdminId: string | null;
  jobTitle: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}): Promise<UserDTO> {
  const [entity, registry] = await Promise.all([
    userDoc.entityId ? EntityModel.findById(userDoc.entityId).lean() : Promise.resolve(null),
    userDoc.studentRegistryId
      ? StudentRegistryModel.findById(userDoc.studentRegistryId).lean()
      : Promise.resolve(null),
  ]);

  let programName: string | null = null;
  if (registry?.programId) {
    const program = await ProgramModel.findById(registry.programId).lean();
    programName = program?.name ?? null;
  }

  return {
    id: String(userDoc._id),
    kind: userDoc.kind,
    login: userDoc.login,
    displayName: userDoc.displayName,
    entityId: userDoc.entityId ?? null,
    entityKind: (entity?.kind as UserDTO['entityKind']) ?? null,
    entityName: entity?.name ?? null,
    studentRegistryId: userDoc.studentRegistryId ?? null,
    matricule: registry?.matricule ?? null,
    programId: registry?.programId ?? null,
    programName,
    parentAdminId: userDoc.parentAdminId ?? null,
    jobTitle: userDoc.jobTitle ?? null,
    isActive: Boolean(userDoc.isActive),
    lastLoginAt: userDoc.lastLoginAt ? new Date(userDoc.lastLoginAt).toISOString() : null,
    createdAt: userDoc.createdAt ? new Date(userDoc.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: userDoc.updatedAt ? new Date(userDoc.updatedAt).toISOString() : new Date().toISOString(),
  };
}

export interface AuthedRequest extends Request {
  user?: UserDTO;
}

export async function requireAuth(req: AuthedRequest, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new DomainError(401, 'UNAUTHORIZED', 'Authentification requise.');
    }
    const token = header.slice(7).trim();
    const payload = verifyAccessToken(token);
    const userDoc = await UserModel.findById(payload.sub).lean();
    if (!userDoc || !userDoc.isActive) {
      throw new DomainError(401, 'UNAUTHORIZED', 'Compte inactif ou introuvable.');
    }
    req.user = await hydrateUserDTO(userDoc as unknown as Parameters<typeof hydrateUserDTO>[0]);
    next();
  } catch (err) {
    if (err instanceof DomainError) {
      next(err);
      return;
    }
    next(new DomainError(401, 'INVALID_TOKEN', 'Session expirée ou jeton invalide.'));
  }
}

export function verifyCsrfOrigin(req: Request, _res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host && !(process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).includes(origin)) {
        next(new DomainError(403, 'CSRF_ORIGIN_MISMATCH', 'Origine de requête non autorisée.'));
        return;
      }
    } catch {
      next(new DomainError(403, 'CSRF_ORIGIN_INVALID', 'En-tête Origin invalide.'));
      return;
    }
  }
  next();
}
