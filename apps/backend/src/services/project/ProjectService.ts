import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { eq, and, isNull, desc, sql } from 'drizzle-orm';
import { projects, projectMembers, users } from '../../db/schema';
import type { Project, PaginatedResponse, ProjectRole } from '@ashare/types';

let dbInstance: ReturnType<typeof drizzle> | null = null;

function getDb(): ReturnType<typeof drizzle> {
  if (!dbInstance) {
    const conn = postgres(process.env.DATABASE_URL || '');
    dbInstance = drizzle(conn);
  }
  return dbInstance;
}

export class ProjectService {
  async listProjects(userId: string, page: number = 1, pageSize: number = 20): Promise<PaginatedResponse<Project>> {
    const db = getDb();
    const offset = (page - 1) * pageSize;

    const memberProjects = await db
      .select({
        id: projects.id,
        owner_id: projects.owner_id,
        name: projects.name,
        description: projects.description,
        status: projects.status,
        created_at: projects.created_at,
        updated_at: projects.updated_at,
        deleted_at: projects.deleted_at,
      })
      .from(projectMembers)
      .innerJoin(projects, eq(projectMembers.project_id, projects.id))
      .where(
        and(
          eq(projectMembers.user_id, userId),
          isNull(projectMembers.deleted_at),
          isNull(projects.deleted_at),
        ),
      )
      .orderBy(desc(projects.updated_at))
      .limit(pageSize)
      .offset(offset);

    const [countResult] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(projectMembers)
      .innerJoin(projects, eq(projectMembers.project_id, projects.id))
      .where(
        and(
          eq(projectMembers.user_id, userId),
          isNull(projectMembers.deleted_at),
          isNull(projects.deleted_at),
        ),
      );

    const total = countResult?.total || 0;

    return {
      items: memberProjects.map((p) => ({
        id: p.id,
        owner_id: p.owner_id,
        name: p.name,
        description: p.description,
        status: p.status as 'active' | 'archived',
        created_at: p.created_at.toISOString(),
        updated_at: p.updated_at.toISOString(),
        deleted_at: p.deleted_at?.toISOString() || null,
      })),
      total,
      page,
      page_size: pageSize,
      total_pages: Math.ceil(total / pageSize),
    };
  }

  async createProject(
    ownerId: string,
    name: string,
    description?: string,
  ): Promise<Project> {
    const db = getDb();

    const [project] = await db
      .insert(projects)
      .values({
        owner_id: ownerId,
        name,
        description: description || null,
        status: 'active',
      })
      .returning();

    if (!project) {
      throw new Error('Failed to create project');
    }

    // Add owner as creator member
    await db.insert(projectMembers).values({
      project_id: project.id,
      user_id: ownerId,
      role: 'creator',
    });

    return {
      id: project.id,
      owner_id: project.owner_id,
      name: project.name,
      description: project.description,
      status: project.status as 'active' | 'archived',
      created_at: project.created_at.toISOString(),
      updated_at: project.updated_at.toISOString(),
      deleted_at: null,
    };
  }

  async getProject(projectId: string, userId: string): Promise<Project & { members: Array<{ user_id: string; role: ProjectRole; name: string; email: string }> }> {
    const db = getDb();

    // verify membership
    const [membership] = await db
      .select()
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.project_id, projectId),
          eq(projectMembers.user_id, userId),
          isNull(projectMembers.deleted_at),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new ProjectError('FORBIDDEN', 'You do not have access to this project');
    }

    const [project] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), isNull(projects.deleted_at)))
      .limit(1);

    if (!project) {
      throw new ProjectError('NOT_FOUND', 'Project not found');
    }

    const members = await db
      .select({
        user_id: projectMembers.user_id,
        role: projectMembers.role,
        name: users.name,
        email: users.email,
      })
      .from(projectMembers)
      .innerJoin(users, eq(projectMembers.user_id, users.id))
      .where(
        and(
          eq(projectMembers.project_id, projectId),
          isNull(projectMembers.deleted_at),
        ),
      );

    return {
      id: project.id,
      owner_id: project.owner_id,
      name: project.name,
      description: project.description,
      status: project.status as 'active' | 'archived',
      created_at: project.created_at.toISOString(),
      updated_at: project.updated_at.toISOString(),
      deleted_at: null,
      members: members.map((m) => ({
        user_id: m.user_id,
        role: m.role as ProjectRole,
        name: m.name,
        email: m.email,
      })),
    };
  }

  async verifyMembership(projectId: string, userId: string): Promise<ProjectRole> {
    const db = getDb();

    const [membership] = await db
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.project_id, projectId),
          eq(projectMembers.user_id, userId),
          isNull(projectMembers.deleted_at),
        ),
      )
      .limit(1);

    if (!membership) {
      throw new ProjectError('FORBIDDEN', 'You do not have access to this project');
    }

    return membership.role as ProjectRole;
  }
}

export class ProjectError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = 'ProjectError';
  }
}

export const projectService = new ProjectService();
