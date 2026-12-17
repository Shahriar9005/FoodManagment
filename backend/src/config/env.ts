import dotenv from 'dotenv';
import path from 'path';

// Load .env from backend directory or root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'university-meal-secure-jwt-secret-2026',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  firebase: {
    projectId: process.env.FIREBASE_PROJECT_ID || 'university-meal-management',
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || '',
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
    // If true or credentials are blank, enables secure local mock/emulator token verification for dev & automated testing
    devMode: process.env.FIREBASE_DEV_MODE !== 'false',
  },
  mealRules: {
    defaultDeadlineTime: process.env.DEFAULT_DEADLINE_TIME || '22:00:00', // 10:00 PM
    maxQuantity: parseInt(process.env.MAX_MEAL_QUANTITY || '2', 10),
    allowedStudentDomain: process.env.ALLOWED_STUDENT_DOMAIN || '@student.university.edu',
    allowedStaffDomain: process.env.ALLOWED_STAFF_DOMAIN || '@university.edu',
  },
};
