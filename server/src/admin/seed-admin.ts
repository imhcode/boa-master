#!/usr/bin/env node
/**
 * Seed first admin user.
 * Usage: node seed-admin.js --email=admin@boa.app --password=secret123 --name=Admin
 *
 * Or via yarn: yarn seed:admin --email=admin@boa.app --password=secret123
 */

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
    console.error('Usage: node seed-admin.js --email=admin@boa.app --password=secret [--name=Admin]');
    process.exit(1);
  }

  // Dynamic import to load NestJS + TypeORM
  const { NestFactory } = await import('@nestjs/core');
  const { AppModule } = await import('../app.module');
  const { AdminService } = await import('../admin/admin.service');

  const app = await NestFactory.createApplicationContext(AppModule);
  const adminService = app.get(AdminService);

  try {
    const result = await adminService.seedAdmin(email, password, name);
    console.log(`✅ Admin seeded: ${result.email} (id: ${result.id})`);
  } catch (err) {
    console.error('❌ Failed to seed admin:', err);
    process.exit(1);
  } finally {
    await app.close();
  }
}

main().catch(console.error);
