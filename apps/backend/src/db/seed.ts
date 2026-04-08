import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { users, projects, projectMembers, sessions, featureFlags } from './schema';
import bcrypt from 'bcryptjs';

async function seed(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  const sql = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sql);

  console.info('Seeding database...');

  // Create admin user
  const adminPasswordHash = await bcrypt.hash('admin123456', 12);
  const [adminUser] = await db
    .insert(users)
    .values({
      email: 'admin@ashare.io',
      password_hash: adminPasswordHash,
      name: 'Admin User',
      plan: 'team',
      plan_status: 'active',
      role: 'admin',
      storage_quota_bytes: 10 * 1024 * 1024 * 1024 * 1024,
    })
    .onConflictDoNothing()
    .returning();

  // Create demo creator user
  const creatorPasswordHash = await bcrypt.hash('creator123456', 12);
  const [creatorUser] = await db
    .insert(users)
    .values({
      email: 'creator@ashare.io',
      password_hash: creatorPasswordHash,
      name: 'Demo Creator',
      plan: 'creator',
      plan_status: 'active',
      storage_quota_bytes: 500 * 1024 * 1024 * 1024,
    })
    .onConflictDoNothing()
    .returning();

  // Create demo editor user
  const editorPasswordHash = await bcrypt.hash('editor123456', 12);
  const [editorUser] = await db
    .insert(users)
    .values({
      email: 'editor@ashare.io',
      password_hash: editorPasswordHash,
      name: 'Demo Editor',
      plan: 'free',
      plan_status: 'active',
    })
    .onConflictDoNothing()
    .returning();

  if (creatorUser && editorUser) {
    // Create a demo project
    const [demoProject] = await db
      .insert(projects)
      .values({
        owner_id: creatorUser.id,
        name: 'My First Video Project',
        description: 'A demo project to explore Ashare features',
        status: 'active',
      })
      .returning();

    if (demoProject) {
      // Add members
      await db.insert(projectMembers).values([
        {
          project_id: demoProject.id,
          user_id: creatorUser.id,
          role: 'creator',
        },
        {
          project_id: demoProject.id,
          user_id: editorUser.id,
          role: 'editor',
          invited_by: creatorUser.id,
        },
      ]);

      // Create a demo session
      await db.insert(sessions).values({
        project_id: demoProject.id,
        creator_id: creatorUser.id,
        title: 'Episode 1 - Raw Footage',
        status: 'ready',
        total_chunks: 10,
        uploaded_chunks: 10,
      });
    }
  }

  // Create feature flags
  await db
    .insert(featureFlags)
    .values([
      {
        key: 'new_camera_ui',
        description: 'Enable the redesigned camera interface',
        enabled_globally: false,
        enabled_for_plans: ['pro', 'team'],
        rollout_percentage: 50,
      },
      {
        key: 'ai_thumbnails',
        description: 'AI-powered thumbnail generation for clips',
        enabled_globally: false,
        enabled_for_plans: ['team'],
        rollout_percentage: 100,
      },
      {
        key: 'batch_download',
        description: 'Allow batch downloading of clips from desktop app',
        enabled_globally: true,
        enabled_for_plans: [],
        rollout_percentage: 100,
      },
      {
        key: 'direct_publish',
        description: 'Publish approved versions directly to YouTube / TikTok',
        enabled_globally: false,
        enabled_for_plans: ['creator', 'pro', 'team'],
        rollout_percentage: 25,
      },
    ])
    .onConflictDoNothing();

  console.info('Seed completed successfully');
  console.info('Demo accounts:');
  console.info('  Admin:   admin@ashare.io   / admin123456');
  console.info('  Creator: creator@ashare.io / creator123456');
  console.info('  Editor:  editor@ashare.io  / editor123456');

  await sql.end();
  process.exit(0);
}

seed().catch((err: Error) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
