export type Role = 'STUDENT' | 'STAFF' | 'ADMIN';

export interface UserProfile {
  id: string;
  firebaseUid: string;
  email: string;
  role: Role;
  status: string;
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

export interface MealItem {
  id?: string;
  mealType: 'BREAKFAST' | 'LUNCH' | 'DINNER';
  quantity: number;
  status: 'PENDING' | 'USED' | 'CANCELLED' | 'EXPIRED' | 'NOT_BOOKED';
  secureToken?: string;
  qrDataUrl?: string;
  usedAt?: string;
  mealDate: string;
  startTime?: string;
  endTime?: string;
}

export interface CookingBreakdown {
  required: number;
  served: number;
  remaining: number;
  singleCount: number;
  doubleCount: number;
}

export interface CookingStats {
  date: string;
  breakdown: {
    BREAKFAST: CookingBreakdown;
    LUNCH: CookingBreakdown;
    DINNER: CookingBreakdown;
  };
  totalRequired: number;
  totalServed: number;
  totalRemaining: number;
}
