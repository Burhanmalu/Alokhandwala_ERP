import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '../db/store';
import { UserProfile, UserRole } from '../schema';
import { hasPermission, PermissionKey } from './index';
import { SESSION_COOKIE_NAME, verifySessionToken } from './session';

export type ApiAuthResult =
  | { ok: true; user: UserProfile }
  | { ok: false; response: NextResponse };

export interface ApiAuthOptions {
  roles?: UserRole[];
  permission?: PermissionKey;
}

/**
 * Verifies the signed HttpOnly session cookie against live database users
 * and enforces optional role/permission checks on the server.
 */
export async function requireApiAuth(
  req: NextRequest,
  options?: ApiAuthOptions
): Promise<ApiAuthResult> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);

  if (!payload) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Authentication required. Please log in.' },
        { status: 401 }
      ),
    };
  }

  await dbStore.ensureSynced(false, ['users']);
  const user = dbStore.getUsers().find((u) => u.id === payload.uid && u.isActive);

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Session is invalid or account is deactivated.' },
        { status: 401 }
      ),
    };
  }

  if (options?.roles && !options.roles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Forbidden: You do not have permission to perform this action.' },
        { status: 403 }
      ),
    };
  }

  if (options?.permission && !hasPermission(user.role, options.permission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: 'Forbidden: Insufficient role permissions.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user };
}
