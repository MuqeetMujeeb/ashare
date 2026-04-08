import bcrypt from 'bcryptjs';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq } from 'drizzle-orm';
import { users } from '../../db/schema';
import { tokenService } from './TokenService';
import { PLAN_LIMITS } from '@ashare/constants';
import type { AuthResponse, UserPlan } from '@ashare/types';
import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '@ashare/constants';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const sql = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(sql);
  }
  return dbInstance;
}

export class AuthService {
  async register(email: string, password: string, name: string): Promise<AuthResponse> {
    const db = getDb();

    if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
      throw new AuthError(
        'VALIDATION_ERROR',
        `Password must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`,
      );
    }

    // Check if user already exists
    const existingUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (existingUsers.length > 0) {
      throw new AuthError('EMAIL_EXISTS', 'An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const plan: UserPlan = 'free' as UserPlan;
    const planLimits = PLAN_LIMITS[plan];

    const [newUser] = await db
      .insert(users)
      .values({
        email: email.toLowerCase(),
        password_hash: passwordHash,
        name,
        plan,
        plan_status: 'active',
        storage_quota_bytes: planLimits.storage_quota_bytes,
      })
      .returning();

    if (!newUser) {
      throw new AuthError('REGISTRATION_FAILED', 'Failed to create user account');
    }

    const accessToken = tokenService.generateAccessToken(
      newUser.id,
      newUser.email,
      newUser.name,
      newUser.plan as UserPlan,
      newUser.role,
    );
    const refreshToken = await tokenService.generateRefreshToken(newUser.id);

    return {
      accessToken,
      refreshToken,
      user: {
        id: newUser.id,
        email: newUser.email,
        name: newUser.name,
        avatar_url: newUser.avatar_url,
        stripe_customer_id: newUser.stripe_customer_id,
        plan: newUser.plan as UserPlan,
        plan_status: newUser.plan_status as 'active',
        storage_quota_bytes: newUser.storage_quota_bytes,
        storage_used_bytes: newUser.storage_used_bytes,
        created_at: newUser.created_at.toISOString(),
        updated_at: newUser.updated_at.toISOString(),
        deleted_at: null,
      },
    };
  }

  async login(email: string, password: string): Promise<AuthResponse> {
    const db = getDb();

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (!user) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.deleted_at) {
      throw new AuthError('ACCOUNT_DELETED', 'This account has been deactivated');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new AuthError('INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const accessToken = tokenService.generateAccessToken(
      user.id,
      user.email,
      user.name,
      user.plan as UserPlan,
      user.role,
    );
    const refreshToken = await tokenService.generateRefreshToken(user.id);

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
        stripe_customer_id: user.stripe_customer_id,
        plan: user.plan as UserPlan,
        plan_status: user.plan_status as 'active',
        storage_quota_bytes: user.storage_quota_bytes,
        storage_used_bytes: user.storage_used_bytes,
        created_at: user.created_at.toISOString(),
        updated_at: user.updated_at.toISOString(),
        deleted_at: user.deleted_at?.toISOString() || null,
      },
    };
  }

  async refresh(refreshTokenStr: string): Promise<{ accessToken: string }> {
    const db = getDb();

    const { userId } = await tokenService.verifyRefreshToken(refreshTokenStr);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      throw new AuthError('USER_NOT_FOUND', 'User not found');
    }

    const { accessToken } = await tokenService.rotateRefreshToken(
      refreshTokenStr,
      user.id,
      user.email,
      user.name,
      user.plan as UserPlan,
      user.role,
    );

    return { accessToken };
  }

  async logout(userId: string, refreshTokenStr: string): Promise<void> {
    try {
      const { tokenId } = await tokenService.verifyRefreshToken(refreshTokenStr);
      await tokenService.revokeRefreshToken(userId, tokenId);
    } catch {
      // Even if token verification fails, we consider logout successful
    }
  }
}

export class AuthError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'AuthError';
  }
}

export const authService = new AuthService();
