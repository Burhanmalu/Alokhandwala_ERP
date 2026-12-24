import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { hashPassword, sanitizeUser } from '@/lib/auth/password';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced(false, ['users']);
    const { searchParams } = new URL(req.url);
    const role = searchParams.get('role');
    const id = searchParams.get('id');

    let users = dbStore.getUsers().filter(u => u.isActive);
    if (id) {
      users = users.filter(u => u.id === id);
    }
    if (role) {
      users = users.filter(u => u.role === role);
    }

    return NextResponse.json({
      success: true,
      data: users.map(sanitizeUser),
    }, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    });
  } catch (err: any) {
    const classified = classifyDbError(err);
    console.error(`[API /api/users] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { permission: 'USER_MANAGEMENT' });
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const newUser = await dbStore.transaction(
      (state) => {
        const user = {
          id: `usr-${Date.now()}`,
          email: body.email,
          fullName: body.fullName,
          phone: body.phone,
          role: body.role || 'SUPERVISOR',
          password: body.password ? hashPassword(body.password) : '',
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        state.users.push(user);
        return sanitizeUser(user);
      },
      ['users']
    );

    return NextResponse.json({
      success: true,
      data: newUser,
    }, {
      headers: {
        'Cache-Control': 'no-store, no-cache',
      },
    });
  } catch (err: any) {
    const classified = classifyDbError(err);
    console.error(`[API /api/users] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { permission: 'USER_MANAGEMENT' });
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const { id, role, fullName, email, phone, password, isActive } = body;
    if (!id) {
      return NextResponse.json({ success: false, error: 'User ID is required' }, { status: 400 });
    }

    const updatedUser = await dbStore.transaction(
      (state) => {
        const user = state.users.find(u => u.id === id);
        if (!user) {
          throw new Error(`User with ID ${id} not found`);
        }
        if (role !== undefined) user.role = role;
        if (fullName !== undefined) user.fullName = fullName;
        if (email !== undefined) user.email = email;
        if (phone !== undefined) user.phone = phone;
        if (password !== undefined && password !== '') user.password = hashPassword(password);
        if (isActive !== undefined) user.isActive = isActive;
        return sanitizeUser(user);
      },
      ['users']
    );

    return NextResponse.json({
      success: true,
      data: updatedUser,
    }, {
      headers: {
        'Cache-Control': 'no-store, no-cache',
      },
    });
  } catch (err: any) {
    const classified = classifyDbError(err);
    console.error(`[API /api/users] GET error (${Date.now() - startedAt}ms) [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.isDbError ? classified.status : 500 }
    );
  }
}
