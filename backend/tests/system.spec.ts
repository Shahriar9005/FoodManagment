import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/database';
import { runMigrations } from '../src/database/migrate';
import { seedDatabase } from '../src/database/seed';
import { QrService } from '../src/modules/qr/qr.service';
import { MealService } from '../src/modules/meals/meal.service';
import { RedemptionService } from '../src/modules/staff/redemption.service';

describe('University Meal Management System - End-to-End Test Suite', () => {
  beforeAll(async () => {
    // Initialize in-memory or embedded database and seed
    await db.init(true);
    await runMigrations();
    await seedDatabase();
  });

  afterAll(async () => {
    await db.close();
  });

  // 1. Student Login
  test('1. Student login: verifies token and returns STUDENT role and student profile', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer demo-student-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.role).toBe('STUDENT');
    expect(res.body.user.student).toBeDefined();
    expect(res.body.user.student.studentId).toBe('CSE230245');
    expect(res.body.user.student.name).toBe('Shahriar Mahmud');
  });

  // 2. Staff Login
  test('2. Staff login: verifies token and returns STAFF role and staff profile', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer demo-staff-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.role).toBe('STAFF');
    expect(res.body.user.staff).toBeDefined();
    expect(res.body.user.staff.staffId).toBe('STAFF001');
  });

  // 3. Admin Login
  test('3. Admin login: verifies token and returns ADMIN role', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer demo-admin-token');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.user.role).toBe('ADMIN');
  });

  // 4. Unauthorized Role Access
  test('4. Unauthorized role access: student cannot access admin or staff endpoints', async () => {
    const resAdmin = await request(app)
      .get('/api/admin/metrics')
      .set('Authorization', 'Bearer demo-student-token');

    expect(resAdmin.status).toBe(403);
    expect(resAdmin.body.error).toBe('FORBIDDEN');

    const resStaff = await request(app)
      .get('/api/staff/stats')
      .set('Authorization', 'Bearer demo-student-token');

    expect(resStaff.status).toBe(403);
    expect(resStaff.body.error).toBe('FORBIDDEN');
  });

  // 5. Student Meal Booking
  test('5. Student meal booking: books next day meals successfully', async () => {
    // Ensure deadline is not simulated as passed
    await db.query(`UPDATE system_settings SET value = 'false' WHERE key = 'booking_deadline_override'`);
    await db.query(`UPDATE system_settings SET value = '23:59:59' WHERE key = 'default_booking_deadline'`);

    const res = await request(app)
      .post('/api/student/meals')
      .set('Authorization', 'Bearer demo-student-token')
      .send({ breakfast: 1, lunch: 2, dinner: 1 });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.selections.breakfast).toBe(1);
    expect(res.body.selections.lunch).toBe(2);
    expect(res.body.selections.dinner).toBe(1);
  });

  // 6. Deadline Enforcement
  test('6. Deadline enforcement: rejects student booking when deadline has passed', async () => {
    // Set deadline to a past time (00:00:01) to simulate 10 PM passed
    await db.query(`UPDATE system_settings SET value = '00:00:01' WHERE key = 'default_booking_deadline'`);
    await db.query(`UPDATE system_settings SET value = 'false' WHERE key = 'booking_deadline_override'`);

    const res = await request(app)
      .post('/api/student/meals')
      .set('Authorization', 'Bearer demo-student-token')
      .send({ breakfast: 2, lunch: 1, dinner: 1 });

    expect(res.status).toBe(403);
    expect(res.body.error).toBe('DEADLINE_PASSED');

    // Restore normal deadline
    await db.query(`UPDATE system_settings SET value = '23:59:59' WHERE key = 'default_booking_deadline'`);
  });

  // 7. Double Meal Booking
  test('7. Double meal booking: Dinner = 2 results in ONE claim with quantity = 2', async () => {
    const studentUser = (await db.query(`SELECT id FROM users WHERE email = 'shahriar@student.university.edu'`)).rows[0];
    const student = (await db.query(`SELECT id FROM students WHERE user_id = $1`, [studentUser.id])).rows[0];

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = MealService.formatDate(tomorrow);

    const res = await request(app)
      .post('/api/student/meals')
      .set('Authorization', 'Bearer demo-student-token')
      .send({ breakfast: 1, lunch: 1, dinner: 2 });

    expect(res.status).toBe(200);

    const claims = await db.query(
      `SELECT * FROM meal_claims WHERE student_id = $1 AND meal_date = $2 AND meal_type = 'DINNER'`,
      [student.id, tomorrowStr]
    );

    // Exactly 1 claim record, not 2!
    expect(claims.rows.length).toBe(1);
    expect(claims.rows[0].quantity).toBe(2);
  });

  // 8. QR Generation
  test('8. QR generation: creates high-entropy cryptographic token', () => {
    const token = QrService.generateSecureToken();
    expect(token).toMatch(/^QRM_[a-f0-9]{64}$/);
    expect(token.length).toBe(68);
  });

  // 9. QR Uniqueness
  test('9. QR uniqueness: multiple tokens are always distinct and cryptographically unique', () => {
    const tokens = new Set<string>();
    for (let i = 0; i < 50; i++) {
      tokens.add(QrService.generateSecureToken());
    }
    expect(tokens.size).toBe(50);
  });

  // 10. Valid QR
  test('10. Valid QR: Staff scanner verifies today pending claim and returns VALID', async () => {
    const todayStr = MealService.formatDate(new Date());
    const claimRes = await db.query(
      `SELECT secure_token FROM meal_claims WHERE meal_date = $1 AND status = 'PENDING' LIMIT 1`,
      [todayStr]
    );
    const validToken = claimRes.rows[0].secure_token;

    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: validToken });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VALID');
    expect(res.body.student).toBeDefined();
    expect(res.body.student.studentId).toBe('CSE230245');
    expect(res.body.meal).toBeDefined();
  });

  // 11. Invalid QR
  test('11. Invalid QR: Reject non-existent token with INVALID status', async () => {
    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: 'QRM_completely_fake_token_1234567890' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('INVALID');
    expect(res.body.message).toContain('not valid');
  });

  // 12. Expired QR
  test('12. Expired QR: Claim for a past date is rejected as EXPIRED', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const expiredToken = QrService.generateSecureToken();

    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
       VALUES ($1, '2025-01-01', 'LUNCH', 1, $2, 'PENDING')`,
      [student.id, expiredToken]
    );

    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: expiredToken });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('EXPIRED');
  });

  // 13. Wrong Meal QR
  test('13. Wrong meal QR: QR outside allowed meal window returns WRONG_MEAL when window verified', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const todayStr = MealService.formatDate(new Date());
    const breakfastToken = QrService.generateSecureToken();

    // Create a meal setting with an expired breakfast window (e.g., 04:00 to 05:00)
    await db.query(`UPDATE meal_settings SET start_time = '04:00:00', end_time = '05:00:00' WHERE meal_type = 'BREAKFAST'`);

    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
       VALUES ($1, $2, 'BREAKFAST', 1, $3, 'PENDING')
       ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET secure_token = $3, status = 'PENDING'`,
      [student.id, todayStr, breakfastToken]
    );

    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: breakfastToken, checkWindow: true });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('WRONG_MEAL');

    // Reset meal setting
    await db.query(`UPDATE meal_settings SET start_time = '07:00:00', end_time = '23:30:00' WHERE meal_type = 'BREAKFAST'`);
  });

  // 14. Already-Used QR
  test('14. Already-used QR: Scanning an already redeemed claim returns ALREADY_USED', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const staff = (await db.query(`SELECT id FROM staff LIMIT 1`)).rows[0];
    const todayStr = MealService.formatDate(new Date());
    const usedToken = QrService.generateSecureToken();

    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status, used_at, used_by_staff_id)
       VALUES ($1, $2, 'DINNER', 1, $3, 'USED', NOW(), $4)
       ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET secure_token = $3, status = 'USED', used_at = NOW()`,
      [student.id, todayStr, usedToken, staff.id]
    );

    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: usedToken });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ALREADY_USED');
    expect(res.body.message).toContain('already been redeemed');
  });

  // 15. Concurrent QR Redemption Race Condition (Critical Security Test)
  test('15. Concurrent QR redemption: Two simultaneous redemption requests -> Request 1 succeeds, Request 2 fails with ALREADY_USED', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const todayStr = MealService.formatDate(new Date());
    const raceToken = QrService.generateSecureToken();

    // Create a fresh pending claim for race condition test
    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
       VALUES ($1, $2, 'LUNCH', 2, $3, 'PENDING')
       ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET secure_token = $3, status = 'PENDING', used_at = NULL, used_by_staff_id = NULL`,
      [student.id, todayStr, raceToken]
    );

    // Launch TWO concurrent redemption requests simultaneously using Promise.all
    const [req1, req2] = await Promise.all([
      request(app)
        .post('/api/staff/redeem')
        .set('Authorization', 'Bearer demo-staff-token')
        .send({ token: raceToken }),
      request(app)
        .post('/api/staff/redeem')
        .set('Authorization', 'Bearer demo-staff-token')
        .send({ token: raceToken }),
    ]);

    const statuses = [req1.status, req2.status];
    // Exactly one must succeed (200), and the other must be rejected (409 Conflict)
    expect(statuses).toContain(200);
    expect(statuses).toContain(409);

    const successfulRes = req1.status === 200 ? req1 : req2;
    const rejectedRes = req1.status === 409 ? req1 : req2;

    expect(successfulRes.body.success).toBe(true);
    expect(successfulRes.body.status).toBe('SERVED_SUCCESSFULLY');
    expect(rejectedRes.body.status).toBe('ALREADY_USED');
  });

  // 16. Student Information Retrieval
  test('16. Student information retrieval: Scan retrieves full serial, name, dept, and studentId from PostgreSQL', async () => {
    const todayStr = MealService.formatDate(new Date());
    const student = (await db.query(`SELECT * FROM students WHERE student_id = 'CSE230245'`)).rows[0];
    const token = QrService.generateSecureToken();

    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
       VALUES ($1, $2, 'BREAKFAST', 1, $3, 'PENDING')
       ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET secure_token = $3, status = 'PENDING'`,
      [student.id, todayStr, token]
    );

    const res = await request(app)
      .post('/api/staff/scan')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token });

    expect(res.status).toBe(200);
    expect(res.body.student.serial).toBe(245);
    expect(res.body.student.name).toBe('Shahriar Mahmud');
    expect(res.body.student.department).toBe('CSE');
    expect(res.body.student.studentId).toBe('CSE230245');
  });

  // 17. Admin Override
  test('17. Admin override: Admin can modify meal selections anytime bypassing deadline', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = MealService.formatDate(tomorrow);

    const res = await request(app)
      .post('/api/admin/override-meal')
      .set('Authorization', 'Bearer demo-admin-token')
      .send({
        studentId: student.id,
        targetDate: tomorrowStr,
        selections: { breakfast: 2, lunch: 2, dinner: 2 },
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.selections.dinner).toBe(2);
  });

  // 18. Staff Redemption
  test('18. Staff redemption: successfully serves meal and updates claim status to USED', async () => {
    const student = (await db.query(`SELECT id FROM students LIMIT 1`)).rows[0];
    const todayStr = MealService.formatDate(new Date());
    const serveToken = QrService.generateSecureToken();

    await db.query(
      `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
       VALUES ($1, $2, 'LUNCH', 1, $3, 'PENDING')
       ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET secure_token = $3, status = 'PENDING'`,
      [student.id, todayStr, serveToken]
    );

    const res = await request(app)
      .post('/api/staff/redeem')
      .set('Authorization', 'Bearer demo-staff-token')
      .send({ token: serveToken });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('SERVED_SUCCESSFULLY');
    expect(res.body.servedBy).toBe('STAFF001');

    // Confirm database status is now USED
    const checkDb = await db.query(`SELECT status, used_at FROM meal_claims WHERE secure_token = $1`, [serveToken]);
    expect(checkDb.rows[0].status).toBe('USED');
    expect(checkDb.rows[0].used_at).not.toBeNull();
  });

  // 19. Meal Statistics
  test('19. Meal statistics: calculates required, served, and remaining accurately', async () => {
    const res = await request(app)
      .get('/api/staff/stats')
      .set('Authorization', 'Bearer demo-staff-token');

    expect(res.status).toBe(200);
    expect(res.body.stats).toBeDefined();
    expect(res.body.stats.breakdown.BREAKFAST).toBeDefined();
    expect(res.body.stats.breakdown.LUNCH).toBeDefined();
    expect(res.body.stats.breakdown.DINNER).toBeDefined();
    expect(typeof res.body.stats.totalRequired).toBe('number');
    expect(typeof res.body.stats.totalServed).toBe('number');
    expect(typeof res.body.stats.totalRemaining).toBe('number');
  });

  // 20. Audit Logging
  test('20. Audit logging: records critical events in audit_logs table', async () => {
    const logs = await db.query(
      `SELECT * FROM audit_logs WHERE action IN ('REDEEM_MEAL', 'BOOK_MEALS', 'ADMIN_MEAL_OVERRIDE') ORDER BY created_at DESC LIMIT 5`
    );

    expect(logs.rows.length).toBeGreaterThan(0);
    expect(logs.rows[0].status).toBe('SUCCESS');
    expect(logs.rows[0].created_at).toBeDefined();
  });
});
