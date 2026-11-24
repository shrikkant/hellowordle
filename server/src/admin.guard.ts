import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthGuard } from './auth.guard';
import { pool } from './db';

// Admin status is read from the database on every request rather than baked
// into the JWT, so granting or revoking it (UPDATE users SET is_admin = ...)
// takes effect immediately, without the user signing in again.
@Injectable()
export class AdminGuard implements CanActivate {
  private readonly auth = new AuthGuard();

  async canActivate(context: ExecutionContext): Promise<boolean> {
    this.auth.canActivate(context);
    const req = context.switchToHttp().getRequest();
    const { rows } = await pool.query<{ is_admin: boolean }>('SELECT is_admin FROM users WHERE id = $1', [
      req.userId,
    ]);
    if (!rows[0]?.is_admin) throw new ForbiddenException('Admin access required');
    return true;
  }
}
