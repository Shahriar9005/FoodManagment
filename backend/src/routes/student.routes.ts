import { Router, Response } from 'express';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import { MealService } from '../modules/meals/meal.service';
import { z } from 'zod';

const router = Router();

// Ensure student role
router.use(authenticateToken);
router.use(requireRole(['STUDENT']));

/**
 * Student Dashboard: Today's meals (with QR codes), Tomorrow's selection, and deadline info.
 */
router.get('/dashboard', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const student = req.user?.student;
    if (!student) {
      res.status(403).json({ success: false, message: 'Student profile not linked to this account.' });
      return;
    }

    const todayData = await MealService.getTodayMeals(student.id);
    const tomorrowData = await MealService.getTomorrowMeals(student.id);

    res.json({
      success: true,
      student,
      today: todayData,
      tomorrow: tomorrowData,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Save tomorrow's meal selections. Strictly enforces the 10:00 PM cutoff on server time!
 */
const mealSelectionSchema = z.object({
  breakfast: z.number().int().min(0).max(2),
  lunch: z.number().int().min(0).max(2),
  dinner: z.number().int().min(0).max(2),
});

router.post('/meals', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const student = req.user?.student;
    if (!student) {
      res.status(403).json({ success: false, message: 'Student profile not found.' });
      return;
    }

    const parsed = mealSelectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: 'INVALID_INPUT',
        message: 'Invalid meal selection quantities. Each meal must be 0, 1, or 2.',
        details: parsed.error.format(),
      });
      return;
    }

    const result = await MealService.saveTomorrowMeals(student.id, parsed.data, {
      userId: req.user?.id,
    });

    res.json(result);
  } catch (err: any) {
    if (err.message.includes('deadline')) {
      res.status(403).json({
        success: false,
        error: 'DEADLINE_PASSED',
        message: err.message,
      });
      return;
    }
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Student Meal History: chronological past days, quantities, and redemption status.
 */
router.get('/history', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const student = req.user?.student;
    if (!student) {
      res.status(403).json({ success: false, message: 'Student profile not found.' });
      return;
    }

    const history = await MealService.getStudentHistory(student.id);
    res.json({
      success: true,
      history,
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
