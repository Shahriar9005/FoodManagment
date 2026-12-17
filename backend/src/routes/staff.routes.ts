import { Router, Response } from 'express';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import { RedemptionService } from '../modules/staff/redemption.service';
import { MealService } from '../modules/meals/meal.service';
import { db } from '../database';

const router = Router();

// Staff and Admin can access staff endpoints
router.use(authenticateToken);
router.use(requireRole(['STAFF', 'ADMIN']));

/**
 * Today's Meal Statistics: Required, Served, Remaining
 */
router.get('/stats', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const stats = await MealService.getCookingRequirements();
    res.json({
      success: true,
      stats,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Step 1: Scan & Verify QR code
 * Returns student information without redeeming yet.
 */
router.post('/scan', async (req: AuthenticatedRequest, res: Response) => {
  const { token, checkWindow } = req.body;
  if (!token) {
    res.status(400).json({ success: false, error: 'Token is required' });
    return;
  }

  try {
    const result = await RedemptionService.validateScan(token, Boolean(checkWindow));
    res.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Step 2: Serve Meal Confirmation
 * Atomic, concurrency-safe redemption using PostgreSQL SELECT ... FOR UPDATE.
 */
router.post('/redeem', async (req: AuthenticatedRequest, res: Response) => {
  const { token } = req.body;
  if (!token) {
    res.status(400).json({ success: false, error: 'Token is required' });
    return;
  }

  const staffUser = req.user!;
  const staffDbId = staffUser.staff?.id;
  const staffCode = staffUser.staff?.staffId || 'ADMIN';

  try {
    const result = await RedemptionService.redeemMeal(
      token,
      staffUser.id,
      staffDbId,
      staffCode
    );

    res.json(result);
  } catch (err: any) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      success: false,
      status: err.status || 'ERROR',
      message: err.message || 'Redemption failed',
    });
  }
});

/**
 * Recent redemptions served today by this staff or overall counter
 */
router.get('/history', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const todayStr = MealService.formatDate(new Date());
    const resClaims = await db.query(
      `SELECT 
         mc.id,
         mc.meal_type,
         mc.quantity,
         mc.used_at,
         s.student_serial,
         s.student_id,
         s.name as student_name,
         s.department as student_department,
         st.staff_id as served_by_code
       FROM meal_claims mc
       JOIN students s ON mc.student_id = s.id
       LEFT JOIN staff st ON mc.used_by_staff_id = st.id
       WHERE mc.meal_date = $1 AND mc.status = 'USED'
       ORDER BY mc.used_at DESC
       LIMIT 50`,
      [todayStr]
    );

    res.json({
      success: true,
      records: resClaims.rows,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
