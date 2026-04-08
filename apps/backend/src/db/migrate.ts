import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import path from 'path';

async function runMigrations(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  const sql = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sql);

  console.info('Running migrations...');

  await migrate(db, {
    migrationsFolder: path.resolve(__dirname, './migrations'),
  });

  console.info('Migrations completed successfully');
  await sql.end();
  process.exit(0);
}

runMigrations().catch((err: Error) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
