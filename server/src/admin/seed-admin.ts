#!/usr/bin/env npx tsx
/**
 * Seed first admin user — standalone, no full NestJS bootstrap.
 * Usage: npx tsx src/admin/seed-admin.ts --email=admin@boa.app --password=secret123 --name=Admin
 */

import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const args = process.argv.slice(2);
function getArg(name: string): string | undefined {
  const idx = args.indexOf(`--${name}`);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : undefined;
}

async function main() {
  const email = getArg('email');
  const password = getArg('password');
  const name = getArg('name') ?? 'Admin';

  if (!email || !password) {
    console.error('Usage: npx tsx src/admin/seed-admin.ts --email=admin@boa.app --password=secret [--name=Admin]');
    process.exit(1);
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('❌ DATABASE_URL not found in .env');
    process.exit(1);
  }

  const ds = new DataSource({
    type: 'postgres',
    url: databaseUrl,
  });

  await ds.initialize();
  console.log('📦 Connected to database');

  try {
    // Check if admin already exists
    const existing = await ds.query(`SELECT id, email FROM users WHERE role = 'admin' LIMIT 1`);
    if (existing.length > 0) {
      console.log(`⚠️  Admin already exists: ${existing[0].email} (${existing[0].id})`);
      return;
    }

    const hash = await bcrypt.hash(password, 10);

    const result = await ds.query(
      `INSERT INTO users (email, password_hash, display_name, auth_provider, is_guest, is_verified, is_premium, role, xp, level, debates_completed, wins)
       VALUES ($1, $2, $3, 'email', false, true, true, 'admin', 0, 1, 0, 0)
       RETURNING id, email`,
      [email, hash, name],
    );

    const admin = result[0];
    console.log(`✅ Admin seeded: ${admin.email} (id: ${admin.id})`);

    // Insert audit log
    await ds.query(
      `INSERT INTO audit_logs (admin_id, action, target_type, target_id, metadata)
       VALUES ($1, 'admin.seed', 'user', $2, '{"source": "seed-cli"}')`,
      [admin.id, admin.id],
    );
  } catch (err: any) {
    console.error('❌ Failed to seed admin:', err.message ?? err);
    process.exit(1);
  } finally {
    await ds.destroy();
  }
}

main().catch(console.error);
