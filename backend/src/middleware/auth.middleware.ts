import { Request, Response, NextFunction } from 'express';
import { AuthService, AuthUser } from '../modules/auth/auth.service';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export async function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_REQUIRED',
      message: 'Access denied. Valid Bearer token required.',
    });
    return;
  }

  const token = authHeader.substring(7).trim();
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'INVALID_TOKEN',
      message: 'Authentication token is empty.',
    });
    return;
  }

  try {
    const verified = await AuthService.verifyToken(token);
    const user = await AuthService.getAuthorizedUser(verified.uid, verified.email);

    if (!user) {
      res.status(403).json({
        success: false,
        error: 'ACCOUNT_NOT_AUTHORIZED',
        message: 'Your account has not been registered or approved for the meal system. Please contact the administrator.',
      });
      return;
    }

    req.user = user;
    next();
  } catch (err: any) {
    res.status(401).json({
      success: false,
      error: 'AUTHENTICATION_FAILED',
      message: err.message || 'Token verification failed',
    });
  }
}

export function requireRole(allowedRoles: ('STUDENT' | 'STAFF' | 'ADMIN')[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentication required',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: 'FORBIDDEN',
        message: `Forbidden. Role '${req.user.role}' does not have access to this resource.`,
      });
      return;
    }

    next();
  };
}
