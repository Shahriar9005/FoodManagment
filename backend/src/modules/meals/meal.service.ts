import { db } from '../../database';
import { QrService } from '../qr/qr.service';
import { AuditService } from '../audit/audit.service';

export type MealType = 'BREAKFAST' | 'LUNCH' | 'DINNER';

export interface MealSelectionInput {
  breakfast: number;
  lunch: number;
  dinner: number;
}

export class MealService {
  /**
   * Helper to format Date as YYYY-MM-DD
   */
  static formatDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  /**
   * Checks if the 10:00 PM deadline has passed for tomorrow's booking based strictly on server time.
   */
  static async checkDeadlineStatus(): Promise<{ isPassed: boolean; deadlineTime: string; serverTime: string; overrideActive: boolean }> {
    const now = new Date();
    const currentHours = now.getHours();
    const currentMinutes = now.getMinutes();
    const currentSeconds = now.getSeconds();
    const serverTimeStr = `${String(currentHours).padStart(2, '0')}:${String(currentMinutes).padStart(2, '0')}:${String(currentSeconds).padStart(2, '0')}`;

    // Check system emergency override
    const overrideRes = await db.query(`SELECT value FROM system_settings WHERE key = 'booking_deadline_override'`);
    const overrideActive = overrideRes.rows[0]?.value === 'true';

    const deadlineRes = await db.query(`SELECT value FROM system_settings WHERE key = 'default_booking_deadline'`);
    const deadlineTime = deadlineRes.rows[0]?.value || '22:00:00';

    const [dHours, dMinutes] = deadlineTime.split(':').map((n: string) => parseInt(n, 10));

    // Deadline check: compare hours and minutes
    const isPassed = !overrideActive && (currentHours > dHours || (currentHours === dHours && currentMinutes >= (dMinutes || 0)));

    return {
      isPassed,
      deadlineTime,
      serverTime: serverTimeStr,
      overrideActive,
    };
  }

  /**
   * Retrieves today's meals and generates QR code data URLs for active claims.
   */
  static async getTodayMeals(studentId: string, todayStr?: string) {
    const date = todayStr || this.formatDate(new Date());

    const claimsRes = await db.query(
      `SELECT mc.*, ms.start_time, ms.end_time 
       FROM meal_claims mc
       LEFT JOIN meal_settings ms ON ms.meal_type = mc.meal_type
       WHERE mc.student_id = $1 AND mc.meal_date = $2
       ORDER BY CASE mc.meal_type 
         WHEN 'BREAKFAST' THEN 1 
         WHEN 'LUNCH' THEN 2 
         WHEN 'DINNER' THEN 3 
         ELSE 4 END`,
      [studentId, date]
    );

    const mealTypes: MealType[] = ['BREAKFAST', 'LUNCH', 'DINNER'];
    const result: Record<string, any> = {};

    for (const type of mealTypes) {
      const claim = claimsRes.rows.find((r) => r.meal_type === type);
      if (claim && claim.quantity > 0) {
        let qrDataUrl = '';
        if (claim.status === 'PENDING') {
          qrDataUrl = await QrService.generateQrDataUrl(claim.secure_token);
        }

        result[type] = {
          id: claim.id,
          mealType: type,
          quantity: claim.quantity,
          status: claim.status,
          secureToken: claim.secure_token,
          qrDataUrl,
          usedAt: claim.used_at,
          mealDate: date,
          startTime: claim.start_time,
          endTime: claim.end_time,
        };
      } else {
        result[type] = {
          mealType: type,
          quantity: 0,
          status: 'NOT_BOOKED',
          mealDate: date,
        };
      }
    }

    return {
      date,
      meals: result,
    };
  }

  /**
   * Retrieves tomorrow's meal selection for the student.
   */
  static async getTomorrowMeals(studentId: string) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = this.formatDate(tomorrow);

    const deadlineInfo = await this.checkDeadlineStatus();

    const claimsRes = await db.query(
      `SELECT meal_type, quantity, status FROM meal_claims 
       WHERE student_id = $1 AND meal_date = $2`,
      [studentId, tomorrowStr]
    );

    const selections = {
      breakfast: 0,
      lunch: 0,
      dinner: 0,
    };

    claimsRes.rows.forEach((r) => {
      if (r.status !== 'CANCELLED') {
        if (r.meal_type === 'BREAKFAST') selections.breakfast = r.quantity;
        if (r.meal_type === 'LUNCH') selections.lunch = r.quantity;
        if (r.meal_type === 'DINNER') selections.dinner = r.quantity;
      }
    });

    return {
      date: tomorrowStr,
      selections,
      deadline: deadlineInfo,
    };
  }

  /**
   * Saves or updates tomorrow's meal selections for a student.
   * Strictly enforces the 10:00 PM deadline on the backend.
   */
  static async saveTomorrowMeals(
    studentId: string,
    selections: MealSelectionInput,
    options: { userId?: string; isAdminOverride?: boolean; targetDate?: string } = {}
  ) {
    const targetDate = options.targetDate || (() => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      return this.formatDate(d);
    })();

    // 1. Enforce 10 PM Deadline unless overridden by Admin
    if (!options.isAdminOverride) {
      const deadlineInfo = await this.checkDeadlineStatus();
      if (deadlineInfo.isPassed) {
        throw new Error('Meal selection deadline (10:00 PM) has passed. Changes for tomorrow are closed.');
      }
    }

    // 2. Validate quantities
    const maxQtyRes = await db.query(`SELECT value FROM system_settings WHERE key = 'max_meal_quantity'`);
    const maxQty = parseInt(maxQtyRes.rows[0]?.value || '2', 10);

    const mealMap: { type: MealType; qty: number }[] = [
      { type: 'BREAKFAST', qty: Math.max(0, Math.min(selections.breakfast, maxQty)) },
      { type: 'LUNCH', qty: Math.max(0, Math.min(selections.lunch, maxQty)) },
      { type: 'DINNER', qty: Math.max(0, Math.min(selections.dinner, maxQty)) },
    ];

    // 3. Atomically upsert meal claims
    return await db.transaction(async (client) => {
      for (const meal of mealMap) {
        if (meal.qty > 0) {
          const existing = await client.query(
            `SELECT id, secure_token, status FROM meal_claims 
             WHERE student_id = $1 AND meal_date = $2 AND meal_type = $3`,
            [studentId, targetDate, meal.type]
          );

          if (existing.rows[0]) {
            await client.query(
              `UPDATE meal_claims 
               SET quantity = $1, status = 'PENDING', updated_at = NOW() 
               WHERE id = $2`,
              [meal.qty, existing.rows[0].id]
            );
          } else {
            const token = QrService.generateSecureToken();
            await client.query(
              `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
               VALUES ($1, $2, $3, $4, $5, 'PENDING')`,
              [studentId, targetDate, meal.type, meal.qty, token]
            );
          }
        } else {
          // Quantity is 0: cancel or remove pending claim
          await client.query(
            `UPDATE meal_claims 
             SET quantity = 0, status = 'CANCELLED', updated_at = NOW() 
             WHERE student_id = $1 AND meal_date = $2 AND meal_type = $3 AND status = 'PENDING'`,
            [studentId, targetDate, meal.type]
          );
        }
      }

      await AuditService.log(
        {
          userId: options.userId,
          action: options.isAdminOverride ? 'ADMIN_MEAL_OVERRIDE' : 'BOOK_MEALS',
          targetType: 'students',
          targetId: studentId,
          metadata: { targetDate, selections, isAdminOverride: !!options.isAdminOverride },
          status: 'SUCCESS',
        },
        client
      );

      return {
        success: true,
        message: 'Meal selections saved successfully',
        date: targetDate,
        selections,
      };
    });
  }

  /**
   * Retrieves meal history for a student across past days.
   */
  static async getStudentHistory(studentId: string, limit = 30) {
    const res = await db.query(
      `SELECT 
         meal_date,
         json_agg(
           json_build_object(
             'mealType', meal_type,
             'quantity', quantity,
             'status', status,
             'usedAt', used_at
           ) ORDER BY CASE meal_type 
             WHEN 'BREAKFAST' THEN 1 
             WHEN 'LUNCH' THEN 2 
             WHEN 'DINNER' THEN 3 
             ELSE 4 END
         ) as meals
       FROM meal_claims
       WHERE student_id = $1 AND quantity > 0
       GROUP BY meal_date
       ORDER BY meal_date DESC
       LIMIT $2`,
      [studentId, limit]
    );

    return res.rows.map((row) => ({
      date: row.meal_date instanceof Date ? row.meal_date.toISOString().split('T')[0] : String(row.meal_date).split('T')[0],
      meals: row.meals,
    }));
  }

  /**
   * Cooking requirement calculation (Requirement 11 & 28 & 29).
   * Calculates required, served, and remaining for a specified date.
   */
  static async getCookingRequirements(targetDateStr?: string) {
    const dateStr = targetDateStr || this.formatDate(new Date());

    const query = `
      SELECT 
        meal_type,
        COUNT(CASE WHEN quantity = 1 THEN 1 END) as single_count,
        COUNT(CASE WHEN quantity = 2 THEN 1 END) as double_count,
        COALESCE(SUM(quantity), 0) as total_required,
        COALESCE(SUM(CASE WHEN status = 'USED' THEN quantity ELSE 0 END), 0) as total_served,
        COALESCE(SUM(CASE WHEN status = 'PENDING' THEN quantity ELSE 0 END), 0) as total_remaining
      FROM meal_claims
      WHERE meal_date = $1 AND status != 'CANCELLED'
      GROUP BY meal_type
    `;

    const res = await db.query(query, [dateStr]);

    const breakdown: Record<string, any> = {
      BREAKFAST: { required: 0, served: 0, remaining: 0, singleCount: 0, doubleCount: 0 },
      LUNCH: { required: 0, served: 0, remaining: 0, singleCount: 0, doubleCount: 0 },
      DINNER: { required: 0, served: 0, remaining: 0, singleCount: 0, doubleCount: 0 },
    };

    let grandRequired = 0;
    let grandServed = 0;
    let grandRemaining = 0;

    res.rows.forEach((r) => {
      const type = r.meal_type as string;
      const req = parseInt(r.total_required, 10);
      const srv = parseInt(r.total_served, 10);
      const rem = parseInt(r.total_remaining, 10);
      const single = parseInt(r.single_count, 10);
      const dbl = parseInt(r.double_count, 10);

      breakdown[type] = {
        required: req,
        served: srv,
        remaining: rem,
        singleCount: single,
        doubleCount: dbl,
      };

      grandRequired += req;
      grandServed += srv;
      grandRemaining += rem;
    });

    return {
      date: dateStr,
      breakdown,
      totalRequired: grandRequired,
      totalServed: grandServed,
      totalRemaining: grandRemaining,
    };
  }
}
