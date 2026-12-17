import { db } from '../../database';
import { AuditService } from '../audit/audit.service';
import { MealService } from '../meals/meal.service';

export interface ScanValidationResult {
  status: 'VALID' | 'ALREADY_USED' | 'INVALID' | 'WRONG_MEAL' | 'EXPIRED' | 'ACCOUNT_ERROR';
  message: string;
  claimId?: string;
  student?: {
    serial: number;
    name: string;
    department: string;
    studentId: string;
  };
  meal?: {
    type: string;
    quantity: number;
    date: string;
  };
  usedAt?: string;
  servedBy?: string;
}

export class RedemptionService {
  /**
   * Helper to clean token input (in case URL or raw token scanned)
   */
  static extractToken(rawInput: string): string {
    const trimmed = rawInput.trim();
    if (trimmed.includes('/redeem/')) {
      const parts = trimmed.split('/redeem/');
      return parts[parts.length - 1];
    }
    return trimmed;
  }

  /**
   * Validates a scanned QR token and returns student info without consuming the claim.
   */
  static async validateScan(rawInput: string, checkMealWindow = false): Promise<ScanValidationResult> {
    const token = this.extractToken(rawInput);
    const todayStr = MealService.formatDate(new Date());

    const res = await db.query(
      `SELECT 
         mc.id as claim_id,
         mc.meal_date,
         mc.meal_type,
         mc.quantity,
         mc.secure_token,
         mc.status as claim_status,
         mc.used_at,
         s.id as student_db_id,
         s.student_serial,
         s.student_id,
         s.name as student_name,
         s.department as student_department,
         s.status as student_status,
         u.status as user_status,
         st.staff_id as used_by_staff_code,
         st.name as used_by_staff_name,
         ms.start_time,
         ms.end_time
       FROM meal_claims mc
       JOIN students s ON mc.student_id = s.id
       JOIN users u ON s.user_id = u.id
       LEFT JOIN staff st ON mc.used_by_staff_id = st.id
       LEFT JOIN meal_settings ms ON ms.meal_type = mc.meal_type
       WHERE mc.secure_token = $1`,
      [token]
    );

    if (res.rows.length === 0) {
      await AuditService.log({
        action: 'FAILED_QR_SCAN',
        targetType: 'meal_claims',
        metadata: { token, reason: 'TOKEN_NOT_FOUND' },
        status: 'FAILED',
      });
      return {
        status: 'INVALID',
        message: 'This QR code is not valid.',
      };
    }

    const row = res.rows[0];
    const claimDateStr = row.meal_date instanceof Date ? row.meal_date.toISOString().split('T')[0] : String(row.meal_date).split('T')[0];

    // Check 1: Already used
    if (row.claim_status === 'USED') {
      await AuditService.log({
        action: 'ALREADY_USED_SCAN_ATTEMPT',
        targetType: 'meal_claims',
        targetId: row.claim_id,
        metadata: { token, studentId: row.student_id, usedAt: row.used_at },
        status: 'WARNING',
      });
      return {
        status: 'ALREADY_USED',
        message: 'This meal QR has already been redeemed.',
        usedAt: row.used_at ? new Date(row.used_at).toLocaleTimeString() : undefined,
        servedBy: row.used_by_staff_name ? `${row.used_by_staff_name} (${row.used_by_staff_code})` : undefined,
      };
    }

    // Check 2: Expired or Cancelled
    if (row.claim_status !== 'PENDING') {
      return {
        status: 'EXPIRED',
        message: 'This QR code is no longer active.',
      };
    }

    // Check 3: Date validity (must match today server date)
    if (claimDateStr !== todayStr) {
      return {
        status: 'EXPIRED',
        message: `This QR is valid for ${claimDateStr}, not for today (${todayStr}).`,
      };
    }

    // Check 4: Student account status
    if (row.student_status !== 'ACTIVE' || row.user_status !== 'ACTIVE') {
      return {
        status: 'ACCOUNT_ERROR',
        message: 'The student account associated with this claim is invalid or suspended.',
      };
    }

    // Check 5: Optional Meal window verification
    if (checkMealWindow && row.start_time && row.end_time) {
      const now = new Date();
      const currentHoursMin = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      if (currentHoursMin < row.start_time || currentHoursMin > row.end_time) {
        return {
          status: 'WRONG_MEAL',
          message: `This QR is for ${row.meal_type} (${row.start_time} - ${row.end_time}). Serving is currently closed for this meal.`,
        };
      }
    }

    // All checks passed -> VALID
    return {
      status: 'VALID',
      message: 'Meal claim verified and valid for distribution.',
      claimId: row.claim_id,
      student: {
        serial: row.student_serial,
        name: row.student_name,
        department: row.student_department,
        studentId: row.student_id,
      },
      meal: {
        type: row.meal_type,
        quantity: row.quantity,
        date: claimDateStr,
      },
    };
  }

  /**
   * Concurrency-safe atomic meal redemption using PostgreSQL row-level locking (SELECT ... FOR UPDATE).
   * Prevents double scanning and concurrent theft.
   */
  static async redeemMeal(
    rawInput: string,
    staffUserId: string,
    staffDbId?: string,
    staffCode = 'STAFF001'
  ) {
    const token = this.extractToken(rawInput);
    const todayStr = MealService.formatDate(new Date());

    return await db.transaction(async (client) => {
      // 1. Row-level lock on the claim to serialize concurrent requests
      const selectRes = await client.query(
        `SELECT 
           mc.id,
           mc.meal_date,
           mc.meal_type,
           mc.quantity,
           mc.status,
           s.student_serial,
           s.student_id,
           s.name as student_name,
           s.department as student_department,
           s.status as student_status
         FROM meal_claims mc
         JOIN students s ON mc.student_id = s.id
         WHERE mc.secure_token = $1
         FOR UPDATE`,
        [token]
      );

      if (selectRes.rows.length === 0) {
        throw { statusCode: 404, status: 'INVALID', message: 'Meal claim token not found' };
      }

      const claim = selectRes.rows[0];
      const claimDateStr = claim.meal_date instanceof Date ? claim.meal_date.toISOString().split('T')[0] : String(claim.meal_date).split('T')[0];

      // Double-scan check under row lock
      if (claim.status === 'USED') {
        throw { statusCode: 409, status: 'ALREADY_USED', message: 'This meal has already been served.' };
      }

      if (claim.status !== 'PENDING') {
        throw { statusCode: 400, status: 'EXPIRED', message: 'This meal claim is no longer pending.' };
      }

      if (claimDateStr !== todayStr) {
        throw { statusCode: 400, status: 'EXPIRED', message: 'This QR code is expired and not valid for today.' };
      }

      if (claim.student_status !== 'ACTIVE') {
        throw { statusCode: 400, status: 'ACCOUNT_ERROR', message: 'Student account is not active.' };
      }

      // 2. Perform the atomic update
      const now = new Date();
      await client.query(
        `UPDATE meal_claims
         SET status = 'USED',
             used_at = $1,
             used_by_staff_id = $2,
             updated_at = $1
         WHERE id = $3`,
        [now, staffDbId || null, claim.id]
      );

      // 3. Log audit event
      await AuditService.log(
        {
          userId: staffUserId,
          action: 'REDEEM_MEAL',
          targetType: 'meal_claims',
          targetId: claim.id,
          metadata: {
            studentId: claim.student_id,
            studentSerial: claim.student_serial,
            mealType: claim.meal_type,
            quantity: claim.quantity,
            staffCode,
            servedAt: now.toISOString(),
          },
          status: 'SUCCESS',
        },
        client
      );

      return {
        success: true,
        status: 'SERVED_SUCCESSFULLY',
        message: 'Meal served successfully',
        student: {
          serial: claim.student_serial,
          name: claim.student_name,
          department: claim.student_department,
          studentId: claim.student_id,
        },
        meal: claim.meal_type,
        quantity: claim.quantity,
        servedAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        servedBy: staffCode,
      };
    });
  }
}
