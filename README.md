# 🎓 University Meal Management System

A complete, production-ready, highly secure **University Dining & Meal Management System** engineered for **1,000+ university students**, featuring separate **Student**, **Staff**, and **Admin** portals.

Built with **Next.js / React (TypeScript)**, **Node.js / Express (TypeScript)**, **PostgreSQL** (with row-level ACID locking), and **Firebase Authentication**.

---

## 🌟 Key Architectural Highlights

1. **Strict Server-Authoritative Role Authorization**
   - Firebase answers: *"Who is this user?"*
   - PostgreSQL answers: *"What is this user authorized to do?"*
   - Client-provided roles, IDs, or timestamps are **never trusted**. Roles are resolved directly from PostgreSQL.
2. **Cryptographically Secure Single-Use QR System**
   - High-entropy cryptographic tokens (`crypto.randomBytes(32)`) with a `UNIQUE` PostgreSQL constraint.
   - 1 token per meal claim (Breakfast, Lunch, Dinner).
   - **Double Meal Rule:** A student booking 2 dinners receives **ONE QR code** representing `quantity = 2`. Scanning it redeems both portions in a single atomic transaction.
3. **Concurrency-Safe Redemption (Double-Scan & Theft Prevention)**
   - Staff redemption runs in an ACID transaction with PostgreSQL row-level locking:
     ```sql
     BEGIN;
     SELECT * FROM meal_claims WHERE secure_token = $1 FOR UPDATE;
     -- Check status === 'PENDING', date === TODAY, etc.
     UPDATE meal_claims SET status = 'USED', used_at = NOW(), used_by_staff_id = $2 WHERE id = claim.id;
     INSERT INTO audit_logs ...
     COMMIT;
     ```
   - Two simultaneous requests for the exact same QR will serialize: **Request 1 succeeds (200 OK), Request 2 receives `ALREADY_USED` (409 Conflict)**.
4. **10:00 PM Server-Enforced Deadline**
   - Meal modifications for tomorrow automatically close at **10:00 PM server time**.
   - Direct API calls attempting to modify meals after 10:00 PM are rejected with `403 DEADLINE_PASSED`.
   - Administrators can override any student's meal at any time.
5. **Kitchen Cooking Requirement & Forecasting Engine**
   - Automatically computes exact quantities for tomorrow's food preparation:
     $$\text{Total Breakfast} = (\text{Single Meals} \times 1) + (\text{Double Meals} \times 2)$$
   - Real-time tracking of **Required**, **Served**, and **Remaining** meals.

---

## 📐 Database Schema & Constraints (PostgreSQL)

- **`users`**: `id` (UUID), `firebase_uid`, `email`, `role` (`STUDENT`, `STAFF`, `ADMIN`), `status`
- **`students`**: `id` (UUID), `user_id` (FK), `student_serial` (UNIQUE), `student_id` (UNIQUE), `name`, `department`, `batch`, `status`
- **`staff`**: `id` (UUID), `user_id` (FK), `staff_id` (UNIQUE), `name`, `department`, `status`
- **`meal_claims`**:
  - `id` (UUID)
  - `student_id` (FK)
  - `meal_date` (DATE)
  - `meal_type` (`BREAKFAST`, `LUNCH`, `DINNER`)
  - `quantity` (0..2)
  - `secure_token` (VARCHAR(128), UNIQUE)
  - `status` (`PENDING`, `USED`, `CANCELLED`, `EXPIRED`)
  - `used_at` (TIMESTAMPTZ)
  - `used_by_staff_id` (FK)
  - **Constraint:** `UNIQUE (student_id, meal_date, meal_type)`
- **`meal_settings`**: `meal_type` (UNIQUE), `start_time`, `end_time`, `deadline_time`, `max_quantity`
- **`system_settings`**: Key-value settings (`default_booking_deadline`, `allowed_student_domain`, `allowed_staff_domain`, `booking_deadline_override`)
- **`audit_logs`**: Immutable security log (`user_id`, `action`, `target_type`, `target_id`, `metadata`, `status`, `ip_address`, `created_at`)

---

## 📱 User Portals

### 1. Student Portal (`/student`)
- **Header Profile**: Displays Student Name, ID (e.g. `CSE230245`), Department (`CSE`), Serial (`#245`).
- **Today's Meals**:
  - Cards for Breakfast, Lunch, Dinner with current status (`NOT SERVED` / `SERVED`).
  - **[ SHOW QR ]**: Opens a large, crisp modal displaying the high-resolution QR code, meal period, quantity, date, and student identity.
- **Tomorrow's Meal Selection**:
  - Quantity controls (`[-] 0 / 1 / 2 [+]`) for Breakfast, Lunch, and Dinner.
  - Live deadline indicator (**Deadline: Today 10:00 PM**).
  - **[ SAVE MEAL PLAN ]** button with instant feedback.
- **Meal History**: Past 30 days of booked meals with timestamps and served statuses.

### 2. Staff Portal (`/staff` and `/staff/scanner`)
- **Dashboard Counters**: Today's Required, Served, and Remaining breakdown with progress bars.
- **Live Camera QR Scanner**:
  - Real-time WebRTC camera stream (`html5-qrcode`) with viewfinder and torch/camera flip.
  - Fallback manual token verification box for testing without a webcam.
- **Clear Scan Result Indicators**:
  - `✓ VALID MEAL`: Shows Student Serial, Name, Department, Student ID, Meal Type, Quantity, and large **[ SERVE MEAL ]** button.
  - `✗ ALREADY USED`: High-visibility red warning with redemption timestamp and staff code.
  - `✗ INVALID QR`: Token not found or malformed.
  - `✗ WRONG MEAL`: Outside active serving window.
  - `✗ EXPIRED QR`: QR valid for a different date.
- **Audio & Haptic Feedback**: Synthesizer chime on valid scans, low warning buzz on already-used/invalid scans, vibration on supported mobile devices.
- **Served Confirmation**: Confirms portion count, timestamp, and staff ID with **[ SCAN NEXT STUDENT ]** button.

### 3. Admin Portal (`/admin`)
- **Cooking Forecast Dashboard**: Real-time breakdown of single & double meal orders for today and tomorrow to plan exact kitchen batches.
- **Student Management (CRUD)**: List, search by ID/Name/Dept, Add student, Toggle Active/Inactive status.
- **Staff Management (CRUD)**: List and register dining counter staff.
- **Emergency Meal Override**: Modify any student's meals on any date bypassing the 10:00 PM deadline.
- **Dining Reports & CSV Export**: Daily, weekly, and monthly tables with single-click CSV report download.
- **Audit Logs Viewer**: Full audit trail of scans, redemptions, booking updates, and deadline overrides.
- **System Settings**: Configure cutoff deadlines, allowed email domains, meal windows, and emergency bypass switches.

---

## 🧪 Automated Test Suite (20 Test Cases)

The backend includes a comprehensive automated test suite in `backend/tests/system.spec.ts`:

| # | Test Case | Description | Status |
|---|---|---|---|
| 1 | Student Login | Verifies token and retrieves `STUDENT` role and student profile | ✅ PASSED |
| 2 | Staff Login | Verifies token and retrieves `STAFF` role and staff profile | ✅ PASSED |
| 3 | Admin Login | Verifies token and retrieves `ADMIN` role | ✅ PASSED |
| 4 | Role Authorization Guard | Student blocked from accessing staff/admin routes (`403 FORBIDDEN`) | ✅ PASSED |
| 5 | Student Meal Booking | Books next day meals successfully | ✅ PASSED |
| 6 | 10:00 PM Deadline Enforcement | Rejects booking when deadline has passed (`403 DEADLINE_PASSED`) | ✅ PASSED |
| 7 | Double Meal Guarantee | Dinner = 2 results in exactly **ONE** claim with `quantity = 2` | ✅ PASSED |
| 8 | QR Generation Entropy | Generates 256-bit cryptographic hex token | ✅ PASSED |
| 9 | QR Uniqueness | 50 consecutive tokens are verified to be distinct | ✅ PASSED |
| 10 | Valid QR Verification | Scanner verifies today's pending claim and returns student info | ✅ PASSED |
| 11 | Invalid QR Rejection | Non-existent token rejected as `INVALID` | ✅ PASSED |
| 12 | Expired QR Rejection | Claim for past date rejected as `EXPIRED` | ✅ PASSED |
| 13 | Wrong Meal QR Rejection | Breakfast QR scanned during lunch rejected as `WRONG_MEAL` | ✅ PASSED |
| 14 | Already-Used QR Rejection | Scanning redeemed claim returns `ALREADY_USED` | ✅ PASSED |
| 15 | **Concurrent Race Condition** | **Two simultaneous requests using same QR: 1 succeeds (200), 1 receives ALREADY_USED (409)** | ✅ PASSED |
| 16 | Student Info Retrieval | Scan returns Serial, Name, Dept, and Student ID from PostgreSQL | ✅ PASSED |
| 17 | Admin Override | Admin modifies student meal selections bypassing deadline | ✅ PASSED |
| 18 | Staff Redemption Execution | Serves meal, transitions status to `USED`, records `used_at` | ✅ PASSED |
| 19 | Meal Statistics Calculation | Correctly aggregates Required, Served, and Remaining | ✅ PASSED |
| 20 | Audit Logging Verification | Records all actions in PostgreSQL `audit_logs` table | ✅ PASSED |

To run the automated tests:
```powershell
npm test
# or
cd backend && npm test
```

---

## 🚀 Quick Start Guide (Local Development)

### Prerequisites
- **Node.js** v18+ and **npm**
- *(Windows PowerShell users)* If `npm` or `.ps1` scripts are blocked by execution policy, run once:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```

### 1. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Environment Setup (Optional for Local Dev)
By default, the backend runs with an embedded **PGlite** PostgreSQL database and `FIREBASE_DEV_MODE=true`, so no external database or Firebase key is required to test locally.
If you want custom settings, copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env.local`.

### 3. Launch Servers
Run the provided PowerShell launcher:
```powershell
.\scripts\start-all.ps1
```
Or start them manually in two terminals from the project root:

**Terminal 1 (Backend API):**
```bash
npm run dev:backend
# Running on http://localhost:4000
```

**Terminal 2 (Frontend Next.js):**
```bash
npm run dev:frontend
# Running on http://localhost:3000
```

### 4. Access the Application
Open **http://localhost:3000** in your browser:
- Click **Student Portal** (Logs in as `Shahriar Mahmud - CSE230245`)
- Click **Staff QR Scanner** (Logs in as `Karim Ullah - STAFF001`)
- Click **Admin Management** (Logs in as `Dr. Robert Vance - Director of Dining`)
- Or click **Sign in with University Google** to test real Google accounts.

---

## 🔐 Real University Google Workspace Setup (Firebase Authentication)

To link real Google Workspace university accounts:

1. Go to the [Firebase Console](https://console.firebase.google.com/) and create a project (e.g. `unidining-prod`).
2. Under **Build > Authentication**:
   - Enable **Google** under Sign-in providers.
   - (Optional) Enable **Email/Password**.
3. In **Settings > Authorized domains**, add your university domain (e.g. `university.edu`, `student.university.edu`, `localhost`).
4. In **Project Settings > Service accounts**:
   - Click **Generate new private key**.
   - Open `backend/.env` and paste:
     ```env
     FIREBASE_PROJECT_ID=unidining-prod
     FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxx@unidining-prod.iam.gserviceaccount.com
     FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
     FIREBASE_DEV_MODE=false
     ```
5. In **Project Settings > General > Your apps (Web app)**:
   - Copy the web credentials into `frontend/.env.local`:
     ```env
     NEXT_PUBLIC_API_URL=http://localhost:4000/api
     NEXT_PUBLIC_FIREBASE_API_KEY=AIzaSy...
     NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=unidining-prod.firebaseapp.com
     NEXT_PUBLIC_FIREBASE_PROJECT_ID=unidining-prod
     ```

---

## 🐳 Production Deployment with Docker Compose

To deploy the complete production stack (PostgreSQL + Backend API + Next.js):

```bash
docker-compose up -d --build
```

- Frontend: `http://your-server-ip:3000`
- Backend API: `http://your-server-ip:4000/api`
- PostgreSQL: `5432` with persistent Docker volume `pgdata`

> **Note on Camera Permissions:** Browser camera access for the Staff QR Scanner requires a secure context (**HTTPS** or `localhost`). When deploying to production, configure an SSL reverse proxy (e.g., Nginx, Caddy, or Cloudflare) with an SSL certificate.

---

## 🛠️ VS Code Extensions Installed
- `dbaeumer.vscode-eslint`
- `esbenp.prettier-vscode`
- `prisma.prisma`
- `ckolkman.vscode-postgres`

---

## 👤 Author
- **Name:** Shahriar Mahmud Apurbo
- **Email:** shahriar9005@gmail.com
