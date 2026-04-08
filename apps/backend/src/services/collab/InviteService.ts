import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, isNull } from 'drizzle-orm';
import { v4 as uuidv4 } from 'uuid';
import { invites, projectMembers, users } from '../../db/schema';
import { INVITE_EXPIRY_HOURS } from '@ashare/constants';
import type { ProjectRole, Invite } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export class InviteService {
  async createInvite(
    projectId: string,
    email: string,
    role: ProjectRole,
    invitedBy: string,
  ): Promise<{ invite_token: string; expires_at: string }> {
    const db = getDb();

    // Check if user is already a member
    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    if (existingUser) {
      const [existingMember] = await db
        .select()
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.project_id, projectId),
            eq(projectMembers.user_id, existingUser.id),
            isNull(projectMembers.deleted_at),
          ),
        )
        .limit(1);

      if (existingMember) {
        throw new InviteError('ALREADY_MEMBER', 'This user is already a member of this project');
      }
    }

    // Check for existing pending invite
    const [existingInvite] = await db
      .select()
      .from(invites)
      .where(
        and(
          eq(invites.project_id, projectId),
          eq(invites.email, email.toLowerCase()),
          isNull(invites.accepted_at),
        ),
      )
      .limit(1);

    if (existingInvite && new Date(existingInvite.expires_at) > new Date()) {
      throw new InviteError('INVITE_EXISTS', 'A pending invite already exists for this email');
    }

    const token = uuidv4();
    const expiresAt = new Date(Date.now() + INVITE_EXPIRY_HOURS * 60 * 60 * 1000);

    await db.insert(invites).values({
      project_id: projectId,
      email: email.toLowerCase(),
      role,
      token,
      invited_by: invitedBy,
      expires_at: expiresAt,
    });

    return {
      invite_token: token,
      expires_at: expiresAt.toISOString(),
    };
  }

  async acceptInvite(token: string, userId: string): Promise<void> {
    const db = getDb();

    const [invite] = await db
      .select()
      .from(invites)
      .where(eq(invites.token, token))
      .limit(1);

    if (!invite) {
      throw new InviteError('NOT_FOUND', 'Invite not found');
    }

    if (invite.accepted_at) {
      throw new InviteError('ALREADY_ACCEPTED', 'This invite has already been accepted');
    }

    if (new Date(invite.expires_at) < new Date()) {
      throw new InviteError('EXPIRED', 'This invite has expired');
    }

    // Verify the accepting user's email matches the invite
    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user || user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new InviteError('EMAIL_MISMATCH', 'This invite was sent to a different email address');
    }

    // Check if already a member
    const [existingMember] = await db
      .select()
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.project_id, invite.project_id),
          eq(projectMembers.user_id, userId),
          isNull(projectMembers.deleted_at),
        ),
      )
      .limit(1);

    if (existingMember) {
      throw new InviteError('ALREADY_MEMBER', 'You are already a member of this project');
    }

    // Add user as project member
    await db.insert(projectMembers).values({
      project_id: invite.project_id,
      user_id: userId,
      role: invite.role,
      invited_by: invite.invited_by,
    });

    // Mark invite as accepted
    await db
      .update(invites)
      .set({ accepted_at: new Date() })
      .where(eq(invites.id, invite.id));
  }
}

export class InviteError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'InviteError';
  }
}

export const inviteService = new InviteService();
