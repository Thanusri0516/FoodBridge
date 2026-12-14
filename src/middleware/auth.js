import { ForbiddenError, UnauthorizedError } from '../domain/stateMachine.js';
import { getUserById, verifyAuthToken } from '../services/authService.js';

export async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      throw new UnauthorizedError('Missing Bearer authentication token');
    }
    const decoded = verifyAuthToken(token);
    req.user = await getUserById(decoded.sub);
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(
          `This action requires one of roles: ${allowedRoles.join(', ')}`
        )
      );
    }
    return next();
  };
}
