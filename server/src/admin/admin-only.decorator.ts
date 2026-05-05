import { SetMetadata } from '@nestjs/common';

export const ADMIN_KEY = 'adminOnly';

/**
 * Decorator to restrict endpoint to admin users only.
 * Must be used together with @UseGuards(JwtAuthGuard, AdminGuard)
 *
 * @example
 * @AdminOnly()
 * @UseGuards(JwtAuthGuard, AdminGuard)
 * @Get('users')
 * listUsers() { ... }
 */
export const AdminOnly = () => SetMetadata(ADMIN_KEY, true);
