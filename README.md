# ScholarAI

ScholarAI is a scholarship eligibility, discovery, document verification, and application management app. It uses Expo/React Native, an Express/TypeScript API, Supabase, and a Python FastAPI service for recommendations and OCR.

## Project layout

```text
infinix_scholar/
├── frontend/             # Expo mobile and web app
├── backend/              # Express API
├── ml/                   # FastAPI recommendations and OCR
└── supabase/migrations/  # Database schema, policies, and seed data
```

For the system diagram, frontend route map, backend API reference, and current
known gaps, see [ARCHITECTURE.md](./ARCHITECTURE.md).

## Requirements

- Node.js and npm
- Python 3.10 or later
- A Supabase project
- Tesseract OCR installed on the PC for image and scanned-PDF OCR
- Expo Go on a phone for mobile testing

On Windows, the default Tesseract location is `C:\Program Files\Tesseract-OCR\tesseract.exe`.

## Supabase setup

Use the Supabase project whose URL is configured as `SUPABASE_URL` in `backend/.env`. In its dashboard, open **SQL Editor → New query**. For a new project, copy and run each SQL file below separately, in order, and confirm it completes before moving to the next:

1. `supabase/migrations/001_schema.sql`
2. `supabase/migrations/002_rls_and_storage.sql`
3. `supabase/migrations/003_seed_demo_data.sql`
4. `supabase/migrations/005_signup_profile_phone.sql`
5. `supabase/migrations/006_application_lifecycle_security.sql`

If the project already has migrations 001–005 applied, run only `006_application_lifecycle_security.sql`; do not rerun earlier files. If you are unsure which migrations were applied, check the project's schema before running them again. Avoid rerunning the schema and RLS files against an existing setup.

`004_admin_provisioning_guide.sql` is instructions, not a migration to run. To provision an admin, create the user in **Authentication → Users**, then follow the SQL example in that guide to set the user's profile role to `admin`. Public registration always creates student accounts.

Never paste the Supabase service-role key into SQL Editor, commit it, or put it in the frontend. If a query fails, stop and resolve the error before rerunning migration files.

## Environment files

Create or update these files. Never commit secrets or put a Supabase service-role key in the frontend.

### `frontend/.env`

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
EXPO_PUBLIC_BACKEND_URL=http://YOUR_PC_WIFI_IPV4:5000
```

For a physical phone, replace `YOUR_PC_WIFI_IPV4` with the **IPv4 Address** shown under **Wireless LAN adapter Wi-Fi** by `ipconfig` (not the Default Gateway). For example:

```env
EXPO_PUBLIC_BACKEND_URL=http://192.168.1.25:5000
```

The IP can change when you change networks. Update it and restart Expo when that happens. When the web app is opened at `localhost`, the frontend automatically uses `localhost:5000`.

### `backend/.env`

```env
PORT=5000
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-private-service-role-key
ML_SERVICE_URL=http://127.0.0.1:8000
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=llama3.2:3b
ALLOWED_ORIGINS=http://localhost:8081,http://127.0.0.1:8081
```

The chatbot and AI Writer use the local Ollama service; no model-provider API
key is required. Install Ollama, start it, and download the configured model:

```powershell
ollama pull llama3.2:3b
ollama list
```

The backend defaults to `http://127.0.0.1:11434` and `llama3.2:3b`. If Ollama
runs on another machine, set `OLLAMA_BASE_URL` to that machine's reachable
Ollama URL. Keep the Ollama service on a trusted network.

The backend permits browser requests only from origins listed in
`ALLOWED_ORIGINS`. If you open the web app from another host or port, add that
exact origin as a comma-separated value and restart the backend. Native Expo
requests do not send a browser `Origin` header.

### `ml/.env`

```env
PORT=8000
TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe
```

`TESSERACT_CMD` is optional if `tesseract` is already on `PATH`. Restart the ML service after changing this file.

## Install dependencies (first run)

Run these commands from separate PowerShell terminals.

### ML service

```powershell
cd D:\infinix_hack\infinix_scholar\ml
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### Backend

```powershell
cd D:\infinix_hack\infinix_scholar\backend
npm install
```

### Frontend

```powershell
cd D:\infinix_hack\infinix_scholar\frontend
npm install
```

## Run the app

Keep all three services running in separate terminals.

### 1. Start ML/OCR

```powershell
cd D:\infinix_hack\infinix_scholar\ml
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Start the backend

```powershell
cd D:\infinix_hack\infinix_scholar\backend
npm run dev
```

The backend should report that it is listening on port `5000`.

### 3. Start Expo

```powershell
cd D:\infinix_hack\infinix_scholar\frontend
npm run start:phone
```

This command detects the PC's current Wi-Fi IPv4 address and the backend's
`PORT` from `backend/.env`, updates only `EXPO_PUBLIC_BACKEND_URL` in
`frontend/.env`, and starts Expo in LAN mode with a clean cache. Keep the
backend terminal running. Open **Expo Go** on the phone and scan the new QR
code; the PC and phone must be on the same Wi-Fi.

If Expo Go still cannot load the project over LAN, stop Expo and try its
tunnel for Metro connectivity:

```powershell
npm run start:phone:tunnel
```

The tunnel only connects Expo Go to Metro; API requests still need the PC's
current Wi-Fi address and a running backend. `npm run start:phone` refreshes
that address automatically each time you use it.

For web preview instead:

```powershell
npx expo start --web
```

## Verify connectivity

Open these URLs on the PC:

- `http://127.0.0.1:5000/health` — expect `"success": true` and `"ml_service_reachable": true`.
- `http://127.0.0.1:8000/health` — expect `"status": "ok"` and `"tesseract_configured": true`.

On the phone, open `http://YOUR_PC_WIFI_IPV4:5000/health` in its browser. If this does not load, the phone cannot reach the backend, so registration and OCR uploads from the app will fail too.

If the phone cannot reach the backend while both devices are on the same Wi-Fi:

1. Run `npm run start:phone` again after changing Wi-Fi; it refreshes the frontend URL and clears Expo's cache.
2. Confirm `http://127.0.0.1:5000/health` works on the PC and the backend terminal says it is listening on `0.0.0.0:5000`.
3. Open `http://<PC_WIFI_IPV4>:5000/health` on the phone. If it does not load, allow inbound TCP port `5000` for **Private** networks in Windows Defender Firewall; do not turn the firewall off.
4. Avoid guest Wi-Fi, VPN routes, or networks with client/device isolation.
5. If Expo Go still cannot load the JavaScript bundle, try the Metro tunnel command above. This does not bypass backend firewall or API reachability.

## OCR behavior and troubleshooting

- Uploads support PDF, JPEG, PNG, and WEBP files up to 10 MB.
- The application document categories are Aadhaar (`identity_proof`), marksheet, and family income certificate. Documents remain optional at initial submission; an admin can request one or more of these categories during review.
- Admin review previews attached documents in a web popup (or the native in-app browser) using a short-lived signed URL, approves individual documents as verified, and approves or rejects applications. Application approval records ScholarAI's review decision, not an external scholarship award.
- Text-based PDFs are read with `pypdf`. Pages without embedded text are rendered with `pypdfium2` and passed to Tesseract.
- Images are read with Tesseract. Use clear, upright, high-resolution scans for best results.
- OCR is decision support only; it does not prove document authenticity and must not automatically reject an application.
- Scholarship recommendations use deterministic eligibility checks first, then a synthetic-relevance model to rank eligible matches when its ML artifact is available. The model does not predict actual scholarship awards; see [ml/README.md](./ml/README.md).
- Supporting documents are optional for initial application submission. Scholarship document lists are guidance; an administrator may request documents during review.
- Personal application-history and saved-profile questions are answered directly from the authenticated student's own records; those private details are not sent to Ollama. General scholarship chat sends relevant public scholarship details and the user's question, not profile, income, document, or reviewer-comment data. The AI Writer uses placeholders instead of sending personal profile facts. Avoid entering sensitive identifiers in prompts and review all generated drafts.
- If Ollama is unavailable or the configured model is missing, the API reports an error instead of returning a repeated generic answer. Confirm Ollama is running, run `ollama pull llama3.2:3b`, and check `OLLAMA_BASE_URL` and `OLLAMA_MODEL` in `backend/.env`.
- Application status changes are stored in `application_status_history`. A document request moves an application to `documents_required`; the student's next submission is recorded as `resubmitted`, after which an administrator resumes review.
- Every submitted/resubmitted version is saved as a read-only application snapshot for admin review.
- Run `006_application_lifecycle_security.sql` after the existing migrations to enable `resubmitted`, store requested document types and submission snapshots, restrict direct status/verification edits, and atomically record authorized transitions and history.

If OCR fails:

1. Confirm the phone can open the backend `/health` URL above.
2. Confirm backend health reports `ml_service_reachable: true`.
3. Confirm ML health reports `tesseract_configured: true`.
4. On Windows, run `& 'C:\Program Files\Tesseract-OCR\tesseract.exe' --version` and check `TESSERACT_CMD` in `ml/.env`.
5. Restart the ML service after changing its environment. If the result says no readable text, try a clearer image or scanned PDF.

The backend falls back to manual review if the ML service is unavailable. A phone-side `Failed to connect` message is a network/backend connection problem, not an OCR extraction result.

## Admin account setup

There are no default admin credentials. Register a student account, then run this in Supabase SQL Editor using that account's email:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = 'admin@example.com'
RETURNING id, email, role;
```

Sign out and sign back in through **Admin Portal Login**. Public registration always assigns the student role.

## Tests

```powershell
cd D:\infinix_hack\infinix_scholar\ml
.\.venv\Scripts\python.exe -m pytest -v

cd D:\infinix_hack\infinix_scholar\backend
npm run build
npm test

cd D:\infinix_hack\infinix_scholar\frontend
npm run typecheck
```

## Demo workflow

1. Register a student and sign in.
2. Complete **Profile → Edit Profile** with academic and financial details.
3. Upload a marksheet or income certificate in **Documents** and inspect **OCR Verification Results**.
4. Browse scholarships, eligibility results, recommendations, and the gap analyzer.
5. Create and submit an application; attach supporting documents if available. An administrator may request documents during review.
6. Sign in as a provisioned admin to review applications and OCR findings.
