# ScholarAI

**AI-Powered Scholarship Eligibility, Recommendation, Verification, and Application Management System**

ScholarAI connects a **React Native (Expo + Expo Router)** mobile-first app, an **Express + TypeScript** backend, **Supabase (Auth, PostgreSQL + RLS, Private Storage)**, **Gemini AI** (backend-only RAG & writing assistant), and a **Python FastAPI ML/OCR service**.

---

## Architecture Overview

```text
ScholarAI/
├── frontend/             # React Native + Expo + Expo Router (TypeScript)
├── backend/              # Node.js + Express + TypeScript + Supabase + Gemini
├── ml/                   # Python + FastAPI + Tesseract/PyPDF OCR + TF-IDF Recommender
└── supabase/migrations/  # PostgreSQL schema, RLS policies, storage policies, demo seeds
```

### Database Architecture (`supabase/migrations/`)
1. `001_schema.sql`: 11 normalized tables (`profiles`, `student_details`, `scholarships`, `student_documents`, `document_verification_results`, `applications`, `application_documents`, `application_status_history`, `saved_scholarships`, `chatbot_messages`, `notifications`) with foreign keys, indexes, unique constraints, and `handle_new_user()` trigger enforcing `role = 'student'` on public signups.
2. `002_rls_and_storage.sql`: Row Level Security policies using non-recursive `is_admin()` helper + private `student-documents` Storage bucket policies.
3. `003_seed_demo_data.sql`: 6 clearly tagged `[DEMO]` sample scholarships (`is_demo = true`, `data_source = 'demo_sample'`).
4. `004_admin_provisioning_guide.sql`: Instructions to promote a Supabase Auth user to `admin` safely.
5. `005_signup_profile_phone.sql`: Saves the optional phone number from signup metadata in `profiles`.

---

## Environment Setup

Copy each `.env.example` to `.env` and fill in your own credentials (never commit `.env` files):

1. **Frontend (`frontend/.env`):**
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   - `EXPO_PUBLIC_BACKEND_URL` — **Use your computer's reachable LAN IP** (e.g., `http://192.168.1.25:5000`) when testing on a physical phone with Expo Go (`localhost` on a phone refers to the phone itself). When running the web app at `localhost`, it automatically targets the backend at `localhost:5000`.
2. **Backend (`backend/.env`):**
   - `PORT` (default `5000`)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ML_SERVICE_URL` (default `http://127.0.0.1:8000`)
   - `GEMINI_API_KEY`
   - `ALLOWED_ORIGINS`
3. **ML Service (`ml/.env`):**
   - `PORT` (default `8000`)
   - `TESSERACT_CMD` (optional on Windows if `tesseract` is already on `PATH`)

---

## Running All Three Services

### 1. Apply Supabase Migrations
Run `001_schema.sql`, `002_rls_and_storage.sql`, `003_seed_demo_data.sql`, and `005_signup_profile_phone.sql` in your Supabase SQL Editor. Student accounts are created by the backend as email-confirmed users, so signup does not require email verification. Keep `SUPABASE_SERVICE_ROLE_KEY` private in `backend/.env`.

### 2. Start Python ML Service (`ml/`)
```powershell
cd d:\infinix_hack\ml
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 3. Start Express Backend (`backend/`)
```powershell
cd d:\infinix_hack\backend
npm run dev
```

### 4. Start Expo Frontend (`frontend/`)
```powershell
cd d:\infinix_hack\frontend
npx expo start
```
Scan the QR code with **Expo Go** (ensure phone and PC are on the same Wi-Fi network and `EXPO_PUBLIC_BACKEND_URL` uses your PC's LAN IP), or press `w` for web preview.

---

## Testing Instructions

- **ML Service (`ml/`):**
  ```powershell
  cd d:\infinix_hack\ml
  .\.venv\Scripts\python.exe -m pytest -v
  ```
- **Backend (`backend/`):**
  ```powershell
  cd d:\infinix_hack\backend
  npm run build
  npm test
  ```
- **Frontend (`frontend/`):**
  ```powershell
  cd d:\infinix_hack\frontend
  npm run typecheck
  ```

---

## End-to-End Demonstration Workflow

1. **Student Registration & Profile:** Open the app -> Register a new Student account -> Sign in -> Go to **Profile -> Edit Profile** and fill in CGPA, family income, degree, department, state, and year.
2. **Document Vault & OCR:** Open **Documents** -> Select document type (e.g., `income_certificate` or `marksheet`) -> Upload a PDF or image -> Inspect **OCR Verification Results** (decision support only).
3. **Discovery, Eligibility & Gap Analyzer:** Open **Scholarships**, **Eligibility**, **Recommended for You**, and **Gap Analyzer** to inspect deterministic pass/fail criteria and missing items.
4. **AI Assistant (English / Tamil):** Open **AI Chat** to ask questions grounded in retrieved scholarships, or **AI Writer** to generate an editable Statement of Purpose.
5. **Apply & Track:** Open an eligible scholarship -> **Apply Now** -> Attach documents -> Edit SOP -> **Save Draft** -> **Review & Submit**.
6. **Admin Review:** Sign in via **Admin Portal** (using a user promoted via `004_admin_provisioning_guide.sql`) -> Review pending application & OCR findings -> Approve or request additional documents -> Student receives a status notification.
