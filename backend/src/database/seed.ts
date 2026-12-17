import crypto from 'crypto';
import { db } from './index';
import { runMigrations } from './migrate';

export async function seedDatabase() {
  console.log('[SEED] Seeding initial database data...');
  await runMigrations();

  // 1. Seed Meal Settings
  await db.query(`
    INSERT INTO meal_settings (meal_type, start_time, end_time, deadline_time, max_quantity, is_active)
    VALUES 
      ('BREAKFAST', '07:00:00', '10:30:00', '22:00:00', 2, true),
      ('LUNCH', '12:00:00', '15:30:00', '22:00:00', 2, true),
      ('DINNER', '19:00:00', '22:30:00', '22:00:00', 2, true)
    ON CONFLICT (meal_type) DO UPDATE SET
      start_time = EXCLUDED.start_time,
      end_time = EXCLUDED.end_time,
      deadline_time = EXCLUDED.deadline_time,
      max_quantity = EXCLUDED.max_quantity;
  `);

  // 2. Seed System Settings
  const settings = [
    { key: 'allowed_student_domain', value: '@student.university.edu', desc: 'Authorized Google email domain for students' },
    { key: 'allowed_staff_domain', value: '@university.edu', desc: 'Authorized Google email domain for staff' },
    { key: 'default_booking_deadline', value: '22:00:00', desc: 'Daily cutoff time (10:00 PM) for next-day meal booking' },
    { key: 'max_meal_quantity', value: '2', desc: 'Maximum allowable meals per period per student' },
    { key: 'booking_deadline_override', value: 'false', desc: 'Admin emergency bypass for student meal changes' },
  ];

  for (const s of settings) {
    await db.query(
      `INSERT INTO system_settings (key, value, description)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, description = EXCLUDED.description`,
      [s.key, s.value, s.desc]
    );
  }

  // 3. Seed Initial Administrator
  const adminEmail = 'admin@university.edu';
  let adminUser = (await db.query(`SELECT id FROM users WHERE email = $1`, [adminEmail])).rows[0];
  if (!adminUser) {
    const res = await db.query(
      `INSERT INTO users (firebase_uid, email, role, status)
       VALUES ($1, $2, 'ADMIN', 'ACTIVE')
       RETURNING id`,
      ['admin-master-uid', adminEmail]
    );
    adminUser = res.rows[0];
    console.log(`[SEED] Created default ADMIN: ${adminEmail}`);
  }

  // 4. Seed Staff Members
  const staffMembers = [
    { email: 'staff1@university.edu', uid: 'staff-001-uid', staffId: 'STAFF001', name: 'Karim Ullah (Counter 1)', dept: 'Dining Operations' },
    { email: 'staff2@university.edu', uid: 'staff-002-uid', staffId: 'STAFF002', name: 'Sarah Khan (Counter 2)', dept: 'Food Distribution' },
  ];

  for (const st of staffMembers) {
    let staffUser = (await db.query(`SELECT id FROM users WHERE email = $1`, [st.email])).rows[0];
    if (!staffUser) {
      const uRes = await db.query(
        `INSERT INTO users (firebase_uid, email, role, status)
         VALUES ($1, $2, 'STAFF', 'ACTIVE')
         RETURNING id`,
        [st.uid, st.email]
      );
      staffUser = uRes.rows[0];
    }
    const existingStaff = (await db.query(`SELECT id FROM staff WHERE staff_id = $1`, [st.staffId])).rows[0];
    if (!existingStaff) {
      await db.query(
        `INSERT INTO staff (user_id, staff_id, name, department, status)
         VALUES ($1, $2, $3, $4, 'ACTIVE')`,
        [staffUser.id, st.staffId, st.name, st.dept]
      );
      console.log(`[SEED] Created STAFF: ${st.staffId} (${st.name})`);
    }
  }

  // 5. Seed Core Students
  const sampleStudents = [
    {
      email: 'shahriar@student.university.edu',
      uid: 'student-245-uid',
      serial: 245,
      studentId: 'CSE230245',
      name: 'Shahriar Mahmud',
      department: 'CSE',
      batch: '2023',
    },
    {
      email: 'ayesha@student.university.edu',
      uid: 'student-101-uid',
      serial: 101,
      studentId: 'EEE230101',
      name: 'Ayesha Rahman',
      department: 'EEE',
      batch: '2023',
    },
    {
      email: 'tanvir@student.university.edu',
      uid: 'student-102-uid',
      serial: 102,
      studentId: 'BBA230102',
      name: 'Tanvir Ahmed',
      department: 'BBA',
      batch: '2023',
    },
  ];

  const studentDbIds: Record<string, string> = {};

  for (const stud of sampleStudents) {
    let u = (await db.query(`SELECT id FROM users WHERE email = $1`, [stud.email])).rows[0];
    if (!u) {
      const uRes = await db.query(
        `INSERT INTO users (firebase_uid, email, role, status)
         VALUES ($1, $2, 'STUDENT', 'ACTIVE')
         RETURNING id`,
        [stud.uid, stud.email]
      );
      u = uRes.rows[0];
    }

    let s = (await db.query(`SELECT id FROM students WHERE student_id = $1`, [stud.studentId])).rows[0];
    if (!s) {
      const sRes = await db.query(
        `INSERT INTO students (user_id, student_serial, student_id, name, department, batch, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'ACTIVE')
         RETURNING id`,
        [u.id, stud.serial, stud.studentId, stud.name, stud.department, stud.batch]
      );
      s = sRes.rows[0];
      console.log(`[SEED] Created STUDENT: ${stud.studentId} (${stud.name})`);
    }
    studentDbIds[stud.studentId] = s.id;
  }

  // 6. Seed Sample Meal Claims for Shahriar Mahmud for Today and Tomorrow
  const todayStr = new Date().toISOString().split('T')[0];
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const shahriarDbId = studentDbIds['CSE230245'];
  if (shahriarDbId) {
    // Today: Breakfast (1, NOT SERVED), Lunch (2, NOT SERVED - Double Meal!), Dinner (1, NOT SERVED)
    const todayClaims = [
      { mealType: 'BREAKFAST', qty: 1, token: 'SECURE_TOKEN_DEMO_BF_' + crypto.randomBytes(16).toString('hex') },
      { mealType: 'LUNCH', qty: 2, token: 'SECURE_TOKEN_DEMO_LU_' + crypto.randomBytes(16).toString('hex') },
      { mealType: 'DINNER', qty: 1, token: 'SECURE_TOKEN_DEMO_DN_' + crypto.randomBytes(16).toString('hex') },
    ];

    for (const claim of todayClaims) {
      await db.query(
        `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
         VALUES ($1, $2, $3, $4, $5, 'PENDING')
         ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET
           quantity = EXCLUDED.quantity`,
        [shahriarDbId, todayStr, claim.mealType, claim.qty, claim.token]
      );
    }

    // Tomorrow: Breakfast (1), Lunch (1), Dinner (2)
    const tomorrowClaims = [
      { mealType: 'BREAKFAST', qty: 1, token: 'SECURE_TOKEN_TOM_BF_' + crypto.randomBytes(16).toString('hex') },
      { mealType: 'LUNCH', qty: 1, token: 'SECURE_TOKEN_TOM_LU_' + crypto.randomBytes(16).toString('hex') },
      { mealType: 'DINNER', qty: 2, token: 'SECURE_TOKEN_TOM_DN_' + crypto.randomBytes(16).toString('hex') },
    ];

    for (const claim of tomorrowClaims) {
      await db.query(
        `INSERT INTO meal_claims (student_id, meal_date, meal_type, quantity, secure_token, status)
         VALUES ($1, $2, $3, $4, $5, 'PENDING')
         ON CONFLICT (student_id, meal_date, meal_type) DO UPDATE SET
           quantity = EXCLUDED.quantity`,
        [shahriarDbId, tomorrowStr, claim.mealType, claim.qty, claim.token]
      );
    }
  }

  // 7. Seed Initial Audit Log
  await db.query(
    `INSERT INTO audit_logs (user_id, action, target_type, target_id, metadata, status)
     VALUES ($1, 'SYSTEM_INIT', 'system', 'root', '{"details":"Initial database migration and seed completed"}'::jsonb, 'SUCCESS')`,
    [adminUser.id]
  );

  console.log('[SEED] Database seed completed successfully!');
}

if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('[SEED] Finished.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[SEED] Failed:', err);
      process.exit(1);
    });
}
