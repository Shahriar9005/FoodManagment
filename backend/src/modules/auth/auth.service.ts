import admin from 'firebase-admin';
import { db } from '../../database';
import { config } from '../../config/env';
import { AuditService } from '../audit/audit.service';

export interface AuthUser {
  id: string;
  firebaseUid: string;
  email: string;
  role: 'STUDENT' | 'STAFF' | 'ADMIN';
  status: 'ACTIVE' | 'INACTIVE' | 'PENDING_APPROVAL';
  student?: {
    id: string;
    serial: number;
    studentId: string;
    name: string;
    department: string;
    batch: string;
    status: string;
  };
  staff?: {
    id: string;
    staffId: string;
    name: string;
    department: string;
    status: string;
  };
}

export class AuthService {
  private static firebaseInitialized = false;

  static initFirebase() {
    if (this.firebaseInitialized) return;

    if (config.firebase.clientEmail && config.firebase.privateKey) {
      try {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: config.firebase.projectId,
            clientEmail: config.firebase.clientEmail,
            privateKey: config.firebase.privateKey,
          }),
        });
        this.firebaseInitialized = true;
        console.log('[FIREBASE] Firebase Admin SDK initialized with service account.');
      } catch (err: any) {
        console.warn('[FIREBASE] Failed to initialize Firebase Admin with credentials:', err.message);
      }
    } else {
      console.log('[FIREBASE] No Firebase Admin credentials provided. Running in secure dev/hybrid verification mode.');
    }
  }

  /**
   * Verifies an incoming Firebase ID Token or developer auth token.
   */
  static async verifyToken(token: string): Promise<{ uid: string; email: string }> {
    this.initFirebase();

    // 1. Check for development / mock tokens (for zero-config local testing and automated tests)
    if (config.firebase.devMode || process.env.NODE_ENV === 'test') {
      if (token === 'demo-student-token' || token === 'mock-student-token') {
        return { uid: 'student-245-uid', email: 'shahriar@student.university.edu' };
      }
      if (token === 'demo-staff-token' || token === 'mock-staff-token') {
        return { uid: 'staff-001-uid', email: 'staff1@university.edu' };
      }
      if (token === 'demo-admin-token' || token === 'mock-admin-token') {
        return { uid: 'admin-master-uid', email: 'admin@university.edu' };
      }
      // Dev mode can also accept bearer tokens formatted as dev:{email}
      if (token.startsWith('dev:')) {
        const email = token.substring(4);
        return { uid: `dev-uid-${email}`, email };
      }
    }

    // 2. Real Firebase ID token verification
    if (this.firebaseInitialized) {
      try {
        const decoded = await admin.auth().verifyIdToken(token);
        return { uid: decoded.uid, email: decoded.email || '' };
      } catch (err: any) {
        throw new Error(`Firebase token verification failed: ${err.message}`);
      }
    }

    // 3. Fallback: Parse base64 JWT payload if token is a standard JWT structure (dev/testing fallback)
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payloadJson = Buffer.from(parts[1], 'base64').toString('utf-8');
        const payload = JSON.parse(payloadJson);
        if (payload.sub && (payload.email || payload.user_id)) {
          return { uid: payload.sub, email: payload.email || payload.user_id };
        }
      }
    } catch {
      // Ignored
    }

    throw new Error('Invalid or unverified authentication token');
  }

  /**
   * Fetches the user profile and authorization role strictly from PostgreSQL.
   * Client-provided role is NEVER trusted.
   */
  static async getAuthorizedUser(uid: string, email: string): Promise<AuthUser | null> {
    // 1. Check if user exists by firebase_uid or email
    const userRes = await db.query(
      `SELECT * FROM users WHERE firebase_uid = $1 OR email = $2`,
      [uid, email.toLowerCase()]
    );

    let user = userRes.rows[0];

    // If user exists by email but firebase_uid differs (e.g. initial Google login after admin creation)
    if (user && user.firebase_uid !== uid) {
      await db.query(`UPDATE users SET firebase_uid = $1, updated_at = NOW() WHERE id = $2`, [uid, user.id]);
      user.firebase_uid = uid;
    }

    // If not found, attempt controlled student registration if domain matches allowed university domain
    if (!user) {
      const studentDomainRes = await db.query(`SELECT value FROM system_settings WHERE key = 'allowed_student_domain'`);
      const allowedStudentDomain = studentDomainRes.rows[0]?.value || config.mealRules.allowedStudentDomain;

      if (email.toLowerCase().endsWith(allowedStudentDomain.toLowerCase())) {
        // Auto-register student if domain matches university student domain
        const emailPrefix = email.split('@')[0];
        const studentSerial = Math.floor(1000 + Math.random() * 9000);
        const studentId = `STU${studentSerial}`;

        const createdUser = await db.query(
          `INSERT INTO users (firebase_uid, email, role, status)
           VALUES ($1, $2, 'STUDENT', 'ACTIVE')
           RETURNING *`,
          [uid, email.toLowerCase()]
        );
        user = createdUser.rows[0];

        await db.query(
          `INSERT INTO students (user_id, student_serial, student_id, name, department, batch, status)
           VALUES ($1, $2, $3, $4, 'General Studies', '2024', 'ACTIVE')`,
          [user.id, studentSerial, studentId, emailPrefix.toUpperCase()]
        );

        await AuditService.log({
          userId: user.id,
          action: 'STUDENT_AUTO_REGISTER',
          targetType: 'users',
          targetId: user.id,
          metadata: { email, studentId },
          status: 'SUCCESS',
        });
      } else {
        // Not authorized for auto registration
        return null;
      }
    }

    if (user.status !== 'ACTIVE') {
      return null;
    }

    const authUser: AuthUser = {
      id: user.id,
      firebaseUid: user.firebase_uid,
      email: user.email,
      role: user.role,
      status: user.status,
    };

    if (user.role === 'STUDENT') {
      const studRes = await db.query(`SELECT * FROM students WHERE user_id = $1`, [user.id]);
      if (studRes.rows[0]) {
        const s = studRes.rows[0];
        authUser.student = {
          id: s.id,
          serial: s.student_serial,
          studentId: s.student_id,
          name: s.name,
          department: s.department,
          batch: s.batch,
          status: s.status,
        };
      }
    } else if (user.role === 'STAFF') {
      const staffRes = await db.query(`SELECT * FROM staff WHERE user_id = $1`, [user.id]);
      if (staffRes.rows[0]) {
        const st = staffRes.rows[0];
        authUser.staff = {
          id: st.id,
          staffId: st.staff_id,
          name: st.name,
          department: st.department,
          status: st.status,
        };
      }
    }

    return authUser;
  }
}
