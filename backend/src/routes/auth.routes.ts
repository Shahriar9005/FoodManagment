import { Router, Response } from 'express';
import { authenticateToken, AuthenticatedRequest } from '../middleware/auth.middleware';
import { AuthService } from '../modules/auth/auth.service';
import { db } from '../database';

const router = Router();

/**
 * Returns current authenticated user profile and role from PostgreSQL.
 */
router.get('/me', authenticateToken, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    success: true,
    user: req.user,
  });
});

/**
 * Fast development login switcher to test Student, Staff, and Admin portals instantly.
 */
router.post('/dev-login', async (req, res) => {
  const { role } = req.body;
  try {
    let email = 'admin@university.edu';
    let token = 'demo-admin-token';

    if (role === 'STUDENT') {
      email = 'shahriar@student.university.edu';
      token = 'demo-student-token';
    } else if (role === 'STAFF') {
      email = 'staff1@university.edu';
      token = 'demo-staff-token';
    }

    const user = await AuthService.getAuthorizedUser(`demo-${role.toLowerCase()}-uid`, email);
    if (!user) {
      res.status(404).json({ success: false, message: 'User profile not found in database. Please run seed.' });
      return;
    }

    res.json({
      success: true,
      token,
      user,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
