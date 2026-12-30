import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { AdminPermission } from '../src/types/adminAuth.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'mnx_session';
export const ADMIN_SESSION_COOKIE_NAME = 'mnx_admin_session';

export interface AuthSessionPayload {
  userId: string;
  role: 'student' | 'admin';
  name: string;
  email: string;
  adminRole?: 'super_admin' | 'sub_admin';
  roleLabel?: string;
  adminCode?: string;
  permissions?: AdminPermission[];
  exp: number;
}

export interface ResolvedAdminSession {
  active: boolean;
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  fullName?: string;
  email?: string;
  username?: string;
  roleLabel?: string;
  adminCode?: string;
}

type AdminSessionResolver = (userId: string) => Promise<ResolvedAdminSession | null>;
let adminSessionResolver: AdminSessionResolver | null = null;

export function setAdminSessionResolver(resolver: AdminSessionResolver): void {
  adminSessionResolver = resolver;
}

export async function resolveActiveAdminSession(session: AuthSessionPayload): Promise<ResolvedAdminSession | null> {
  if (session.role !== 'admin') return null;
  if (session.userId === 'admin' || session.adminRole === 'super_admin' || !session.adminRole) {
    return {
      active: true,
      isSuperAdmin: true,
      permissions: [
        'view_overview',
        'manage_applications',
        'manage_users',
        'manage_services',
        'manage_payments',
        'manage_documents',
        'manage_content',
        'manage_automation',
        'site_settings'
      ],
      fullName: session.name,
      email: session.email,
      username: 'admin',
      roleLabel: 'Super Admin (Founder & CEO)',
      adminCode: session.adminCode || 'SA-001'
    };
  }
  if (adminSessionResolver) {
    const resolved = await adminSessionResolver(session.userId);
    if (!resolved || !resolved.active) return null;
    return resolved;
  }
  return {
    active: true,
    isSuperAdmin: false,
    permissions: Array.isArray(session.permissions) ? session.permissions : ['view_overview'],
    fullName: session.name,
    email: session.email,
    roleLabel: session.roleLabel || 'Administrator',
    adminCode: session.adminCode || ''
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

export function signSessionToken(payload: Omit<AuthSessionPayload, 'exp'>, ttlSeconds = 60 * 60 * 24 * 7): string {
  const fullPayload: AuthSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export interface DocumentDownloadTokenPayload {
  docId: string;
  userId: string;
  appId: string;
  exp: number;
}

const getDownloadSigningSecret = (): string => {
  const envSecret = process.env.DOWNLOAD_TOKEN_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  return SESSION_SECRET;
};

export function signDocumentDownloadToken(
  payload: Omit<DocumentDownloadTokenPayload, 'exp'>,
  ttlSeconds = 60 * 60 * 24 * 7
): string {
  const fullPayload: DocumentDownloadTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', getDownloadSigningSecret()).update(`dl:${encoded}`).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyDocumentDownloadToken(token: string): DocumentDownloadTokenPayload | null {
  try {
    if (!token || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', getDownloadSigningSecret()).update(`dl:${encoded}`).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as DocumentDownloadTokenPayload;
    if (!parsed?.docId || !parsed?.userId || !parsed?.appId || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string): AuthSessionPayload | null {
  try {
    if (!token || !token.includes('.')) return null;
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig, 'utf-8');
    const expBuf = Buffer.from(expectedSig, 'utf-8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as AuthSessionPayload;
    if (!parsed.userId || !parsed.role || !parsed.exp) return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAge = 60 * 60 * 24 * 7;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function setAdminSessionCookie(res: Response, token: string): void {
  const maxAge = 60 * 60 * 24 * 7;
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearAdminSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${ADMIN_SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function extractAuthFromRequest(
  req: Request,
  preferRole?: 'student' | 'admin'
): {
  session: AuthSessionPayload | null;
  viaCookieOnly: boolean;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = verifySessionToken(token);
    if (session) return { session, viaCookieOnly: false };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieOrder =
    preferRole === 'admin'
      ? [ADMIN_SESSION_COOKIE_NAME, SESSION_COOKIE_NAME]
      : [SESSION_COOKIE_NAME, ADMIN_SESSION_COOKIE_NAME];

  for (const cookieName of cookieOrder) {
    const cookieToken = cookies[cookieName];
    if (cookieToken) {
      const session = verifySessionToken(cookieToken);
      if (session) return { session, viaCookieOnly: true };
    }
  }

  return { session: null, viaCookieOnly: false };
}

function verifyMutationOriginIfCookie(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const hostHeader = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    const allowedHosts = hostHeader.split(',').map(h => h.trim().toLowerCase());
    return allowedHosts.includes(originHost.toLowerCase());
  } catch {
    return false;
  }
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthSessionPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { session, viaCookieOnly } = extractAuthFromRequest(req);
  if (!session) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }
  if (viaCookieOnly && !verifyMutationOriginIfCookie(req)) {
    return res.status(403).json({ success: false, message: 'Origin verification failed.' });
  }
  req.auth = session;
  next();
}

export function requireStudent(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { session, viaCookieOnly } = extractAuthFromRequest(req, 'student');
  if (!session) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }
  if (viaCookieOnly && !verifyMutationOriginIfCookie(req)) {
    return res.status(403).json({ success: false, message: 'Origin verification failed.' });
  }
  if (session.role !== 'student' && session.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Student account required.' });
  }
  req.auth = session;
  next();
}

export async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { session, viaCookieOnly } = extractAuthFromRequest(req, 'admin');
  if (!session) {
    return res.status(401).json({ success: false, message: 'Authentication required. Please sign in.' });
  }
  if (viaCookieOnly && !verifyMutationOriginIfCookie(req)) {
    return res.status(403).json({ success: false, message: 'Origin verification failed.' });
  }
  if (session.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Authorized administrator privileges required.' });
  }
  const resolved = await resolveActiveAdminSession(session);
  if (!resolved) {
    return res.status(401).json({ success: false, message: 'This administrator account has been disabled or removed.' });
  }
  req.auth = {
    ...session,
    name: resolved.fullName || session.name,
    email: resolved.email || session.email,
    adminRole: resolved.isSuperAdmin ? 'super_admin' : 'sub_admin',
    roleLabel: resolved.roleLabel || (resolved.isSuperAdmin ? 'Super Admin (Founder & CEO)' : 'Administrator'),
    adminCode: resolved.adminCode || (resolved.isSuperAdmin ? 'SA-001' : ''),
    permissions: resolved.permissions
  };
  next();
}

export async function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  await requireAdmin(req, res, () => {
    if (req.auth?.adminRole !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: 'Super Administrator privileges are required for this action.'
      });
    }
    next();
  });
}

export function requirePermission(required: AdminPermission | AdminPermission[]) {
  const list = Array.isArray(required) ? required : [required];
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    await requireAdmin(req, res, () => {
      if (req.auth?.adminRole === 'super_admin') {
        return next();
      }
      const userPerms = new Set<string>(req.auth?.permissions || []);
      const allowed = list.some((perm) => userPerms.has(perm));
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: 'Your administrator account does not have permission for this section.'
        });
      }
      next();
    });
  };
}
