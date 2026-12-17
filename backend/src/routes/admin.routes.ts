import { Router, Response } from 'express';
import { authenticateToken, requireRole, AuthenticatedRequest } from '../middleware/auth.middleware';
import { AdminService } from '../modules/admin/admin.service';
import { MealService } from '../modules/meals/meal.service';
import { AuditService } from '../modules/audit/audit.service';
import { db } from '../database';

const router = Router();

// Strict Admin-only access
router.use(authenticateToken);
router.use(requireRole(['ADMIN']));

/**
 * Dashboard Overview
 */
router.get('/metrics', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const data = await AdminService.getDashboardMetrics();
    res.json({ success: true, ...data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Cooking requirement breakdown by date
 */
router.get('/cooking-requirements', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const date = (req.query.date as string) || MealService.formatDate(new Date());
    const data = await MealService.getCookingRequirements(date);
    res.json({ success: true, ...data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Students Management
 */
router.get('/students', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const search = req.query.search as string;
    const limit = parseInt(req.query.limit as string || '50', 10);
    const offset = parseInt(req.query.offset as string || '0', 10);
    const result = await AdminService.listStudents(search, limit, offset);
    res.json({ success: true, ...result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/students', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const newStudent = await AdminService.addStudent(req.body, req.user!.id);
    res.status(201).json({ success: true, student: newStudent });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.patch('/students/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const studentId = String(req.params.id);
    const updated = await AdminService.updateStudent(studentId, req.body, req.user!.id);
    res.json({ success: true, student: updated });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete('/students/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    await db.query(`UPDATE students SET status = 'INACTIVE' WHERE id = $1`, [id]);
    await AuditService.log({
      userId: req.user!.id,
      action: 'DEACTIVATE_STUDENT',
      targetType: 'students',
      targetId: id,
      status: 'SUCCESS',
    });
    res.json({ success: true, message: 'Student deactivated' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Staff Management
 */
router.get('/staff', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const staffList = await AdminService.listStaff();
    res.json({ success: true, staff: staffList });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/staff', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const newStaff = await AdminService.addStaff(req.body, req.user!.id);
    res.status(201).json({ success: true, staff: newStaff });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete('/staff/:id', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    await db.query(`UPDATE staff SET status = 'INACTIVE' WHERE id = $1`, [id]);
    await AuditService.log({
      userId: req.user!.id,
      action: 'DEACTIVATE_STAFF',
      targetType: 'staff',
      targetId: id,
      status: 'SUCCESS',
    });
    res.json({ success: true, message: 'Staff deactivated' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Settings & Deadline Configuration
 */
router.get('/settings', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = await AdminService.getSettings();
    res.json({ success: true, ...settings });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/settings', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { key, value } = req.body;
    if (!key || value === undefined) {
      res.status(400).json({ success: false, error: 'Key and value required' });
      return;
    }
    const updated = await AdminService.updateSystemSetting(key, String(value), req.user!.id);
    res.json({ success: true, setting: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Emergency Meal Override: Admin modifies student meal bypass deadline
 */
router.post('/override-meal', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { studentId, targetDate, selections } = req.body;
    if (!studentId || !selections) {
      res.status(400).json({ success: false, error: 'Student ID and selections required' });
      return;
    }

    const result = await MealService.saveTomorrowMeals(studentId, selections, {
      userId: req.user!.id,
      isAdminOverride: true,
      targetDate,
    });

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Meal Reports (Daily / Weekly / Monthly)
 */
router.get('/reports', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const days = parseInt(req.query.days as string || '7', 10);
    const data = await AdminService.getReportData(days);
    res.json({ success: true, reports: data });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/reports/csv', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const days = parseInt(req.query.days as string || '30', 10);
    const data = await AdminService.getReportData(days);
    const csv = AdminService.generateCsv(data);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="meal_report_${days}days.csv"`);
    res.send(csv);
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Audit Logs
 */
router.get('/audit-logs', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string || '100', 10);
    const offset = parseInt(req.query.offset as string || '0', 10);
    const action = req.query.action as string;

    const logs = await AuditService.getLogs(limit, offset, action);
    res.json({ success: true, logs });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

export default router;
