import { db } from '../../database';
import { AuditService } from '../audit/audit.service';
import { MealService } from '../meals/meal.service';

export class AdminService {
  /**
   * High level Admin Dashboard Metrics
   */
  static async getDashboardMetrics() {
    const todayStr = MealService.formatDate(new Date());
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = MealService.formatDate(tomorrow);

    const studentsCountRes = await db.query(`SELECT COUNT(*) as count FROM students WHERE status = 'ACTIVE'`);
    const staffCountRes = await db.query(`SELECT COUNT(*) as count FROM staff WHERE status = 'ACTIVE'`);

    const todayCooking = await MealService.getCookingRequirements(todayStr);
    const tomorrowCooking = await MealService.getCookingRequirements(tomorrowStr);

    const deadlineInfo = await MealService.checkDeadlineStatus();

    return {
      totalActiveStudents: parseInt(studentsCountRes.rows[0]?.count || '0', 10),
      totalActiveStaff: parseInt(staffCountRes.rows[0]?.count || '0', 10),
      today: todayCooking,
      tomorrow: tomorrowCooking,
      deadlineInfo,
    };
  }

  /**
   * Students CRUD
   */
  static async listStudents(search?: string, limit = 50, offset = 0) {
    let sql = `
      SELECT s.*, u.email, u.status as user_status 
      FROM students s
      JOIN users u ON s.user_id = u.id
    `;
    const params: any[] = [];

    if (search) {
      sql += ` WHERE (s.name ILIKE $1 OR s.student_id ILIKE $1 OR s.department ILIKE $1 OR u.email ILIKE $1)`;
      params.push(`%${search}%`);
    }

    sql += ` ORDER BY s.student_serial ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(limit, offset);

    const res = await db.query(sql, params);
    const countRes = await db.query(`SELECT COUNT(*) FROM students`);

    return {
      students: res.rows,
      total: parseInt(countRes.rows[0]?.count || '0', 10),
    };
  }

  static async addStudent(data: {
    email: string;
    studentSerial: number;
    studentId: string;
    name: string;
    department: string;
    batch?: string;
  }, adminUserId: string) {
    return await db.transaction(async (client) => {
      // Create user
      const userRes = await client.query(
        `INSERT INTO users (firebase_uid, email, role, status)
         VALUES ($1, $2, 'STUDENT', 'ACTIVE')
         RETURNING id`,
        [`stu-uid-${Date.now()}`, data.email.toLowerCase()]
      );
      const userId = userRes.rows[0].id;

      // Create student
      const studRes = await client.query(
        `INSERT INTO students (user_id, student_serial, student_id, name, department, batch, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
         RETURNING *`,
        [userId, data.studentSerial, data.studentId, data.name, data.department, data.batch || '2024']
      );

      await AuditService.log({
        userId: adminUserId,
        action: 'CREATE_STUDENT',
        targetType: 'students',
        targetId: studRes.rows[0].id,
        metadata: { studentId: data.studentId, email: data.email },
        status: 'SUCCESS',
      }, client);

      return studRes.rows[0];
    });
  }

  static async updateStudent(id: string, data: Partial<{
    name: string;
    department: string;
    batch: string;
    status: 'ACTIVE' | 'INACTIVE';
  }>, adminUserId: string) {
    const fields: string[] = [];
    const values: any[] = [];
    let idx = 1;

    if (data.name !== undefined) {
      fields.push(`name = $${idx++}`);
      values.push(data.name);
    }
    if (data.department !== undefined) {
      fields.push(`department = $${idx++}`);
      values.push(data.department);
    }
    if (data.batch !== undefined) {
      fields.push(`batch = $${idx++}`);
      values.push(data.batch);
    }
    if (data.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(data.status);
    }

    if (fields.length === 0) return null;

    values.push(id);
    const sql = `UPDATE students SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${idx} RETURNING *`;
    const res = await db.query(sql, values);

    await AuditService.log({
      userId: adminUserId,
      action: 'UPDATE_STUDENT',
      targetType: 'students',
      targetId: id,
      metadata: data,
      status: 'SUCCESS',
    });

    return res.rows[0];
  }

  /**
   * Staff CRUD
   */
  static async listStaff() {
    const res = await db.query(`
      SELECT st.*, u.email, u.status as user_status
      FROM staff st
      JOIN users u ON st.user_id = u.id
      ORDER BY st.created_at ASC
    `);
    return res.rows;
  }

  static async addStaff(data: {
    email: string;
    staffId: string;
    name: string;
    department?: string;
  }, adminUserId: string) {
    return await db.transaction(async (client) => {
      const userRes = await client.query(
        `INSERT INTO users (firebase_uid, email, role, status)
         VALUES ($1, $2, 'STAFF', 'ACTIVE')
         RETURNING id`,
        [`staff-uid-${Date.now()}`, data.email.toLowerCase()]
      );

      const staffRes = await client.query(
        `INSERT INTO staff (user_id, staff_id, name, department, status)
         VALUES ($1, $2, $3, $4, 'ACTIVE')
         RETURNING *`,
        [userRes.rows[0].id, data.staffId, data.name, data.department || 'Dining Services']
      );

      await AuditService.log({
        userId: adminUserId,
        action: 'CREATE_STAFF',
        targetType: 'staff',
        targetId: staffRes.rows[0].id,
        metadata: { staffId: data.staffId, email: data.email },
        status: 'SUCCESS',
      }, client);

      return staffRes.rows[0];
    });
  }

  /**
   * Meal Settings & Deadlines
   */
  static async getSettings() {
    const mealSettingsRes = await db.query(`SELECT * FROM meal_settings ORDER BY meal_type`);
    const systemSettingsRes = await db.query(`SELECT * FROM system_settings`);

    const sysMap: Record<string, string> = {};
    systemSettingsRes.rows.forEach((r) => {
      sysMap[r.key] = r.value;
    });

    return {
      mealSettings: mealSettingsRes.rows,
      systemSettings: sysMap,
    };
  }

  static async updateSystemSetting(key: string, value: string, adminUserId: string) {
    await db.query(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [key, value]
    );

    await AuditService.log({
      userId: adminUserId,
      action: 'UPDATE_SYSTEM_SETTING',
      targetType: 'system_settings',
      targetId: key,
      metadata: { key, value },
      status: 'SUCCESS',
    });

    return { key, value };
  }

  /**
   * Reports (Daily, Weekly, Monthly)
   */
  static async getReportData(days = 7) {
    const res = await db.query(`
      SELECT 
        meal_date,
        meal_type,
        COALESCE(SUM(quantity), 0) as required,
        COALESCE(SUM(CASE WHEN status = 'USED' THEN quantity ELSE 0 END), 0) as served
      FROM meal_claims
      WHERE status != 'CANCELLED' AND meal_date >= CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY meal_date, meal_type
      ORDER BY meal_date DESC, meal_type
    `);

    // Group by date
    const reportMap: Record<string, any> = {};
    res.rows.forEach((row) => {
      const d = row.meal_date instanceof Date ? row.meal_date.toISOString().split('T')[0] : String(row.meal_date).split('T')[0];
      if (!reportMap[d]) {
        reportMap[d] = {
          date: d,
          breakfastReq: 0,
          breakfastSrv: 0,
          lunchReq: 0,
          lunchSrv: 0,
          dinnerReq: 0,
          dinnerSrv: 0,
          totalReq: 0,
          totalSrv: 0,
        };
      }

      const req = parseInt(row.required, 10);
      const srv = parseInt(row.served, 10);

      if (row.meal_type === 'BREAKFAST') {
        reportMap[d].breakfastReq = req;
        reportMap[d].breakfastSrv = srv;
      } else if (row.meal_type === 'LUNCH') {
        reportMap[d].lunchReq = req;
        reportMap[d].lunchSrv = srv;
      } else if (row.meal_type === 'DINNER') {
        reportMap[d].dinnerReq = req;
        reportMap[d].dinnerSrv = srv;
      }

      reportMap[d].totalReq += req;
      reportMap[d].totalSrv += srv;
    });

    return Object.values(reportMap);
  }

  static generateCsv(reportRows: any[]): string {
    const headers = [
      'Date',
      'Breakfast Required',
      'Breakfast Served',
      'Breakfast Remaining',
      'Lunch Required',
      'Lunch Served',
      'Lunch Remaining',
      'Dinner Required',
      'Dinner Served',
      'Dinner Remaining',
      'Total Required',
      'Total Served',
      'Total Remaining',
    ];

    const lines = [headers.join(',')];

    reportRows.forEach((r) => {
      const bfRem = r.breakfastReq - r.breakfastSrv;
      const luRem = r.lunchReq - r.lunchSrv;
      const dnRem = r.dinnerReq - r.dinnerSrv;
      const totRem = r.totalReq - r.totalSrv;

      lines.push([
        r.date,
        r.breakfastReq,
        r.breakfastSrv,
        bfRem,
        r.lunchReq,
        r.lunchSrv,
        luRem,
        r.dinnerReq,
        r.dinnerSrv,
        dnRem,
        r.totalReq,
        r.totalSrv,
        totRem,
      ].join(','));
    });

    return lines.join('\n');
  }
}
