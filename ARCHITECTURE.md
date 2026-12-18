# ScholarAI Architecture and Route Reference

## System overview

```text
Expo Router app (web / iOS / Android)
        │ Supabase Auth access token
        ▼
Express API (/api/*) ───────► Supabase Auth, PostgreSQL, private Storage
        │
        ├── recommendations ─► FastAPI POST /ml/recommendations
        ├── document OCR ────► FastAPI POST /ml/ocr/verify
        └── AI chat/writer ──► Local Ollama service (llama3.2:3b by default)
```

The Expo app talks to Express for application data and uses Supabase Auth for
sessions. Express verifies the access token, applies role checks, and accesses
the database and private document bucket with server-side credentials. Student
data is scoped to the authenticated user. Admin routes require the admin role.
The ML service is an internal backend dependency; the mobile and web clients
should not call it directly.

### Main data relationships

- `profiles` stores the authenticated user's display details and role.
- `student_details` stores the student's academic and financial profile.
- `scholarships` stores the scholarship catalogue maintained by admins.
- `student_documents` stores private document metadata; files live in the
  `student-documents` Storage bucket.
- `document_verification_results` stores OCR extraction and review results.
- `applications` links a student to a scholarship. `application_documents`
  links the documents attached to an application.
- `application_status_history` records lifecycle events;
  `application_submission_snapshots` preserves each submitted version.
- `saved_scholarships`, `chatbot_messages`, and `notifications` support saved
  items, assistant history, and in-app alerts.

Apply migrations `001`, `002`, `003`, `005`, and `006` in order on a fresh
project. Migration `004` is an admin provisioning guide, not a schema
migration. Existing-project instructions are in the Supabase section of
[README.md](./README.md).

## Frontend route map

Expo route names below correspond to files in `frontend/app`. Group names in
parentheses are organizational and do not appear in the URL.

| Area / screen | Expo route | API / service used | Access |
|---|---|---|---|
| Root and onboarding | `/`, `/onboarding` | Supabase Auth session restore | Public entry |
| Student login / registration / password recovery | `/(auth)/login`, `/(auth)/register`, `/(auth)/forgot-password` | Supabase Auth; `POST /api/auth/register`; `GET /api/auth/me` | Public / current user |
| Admin login | `/(auth)/admin-login` | Supabase Auth; `GET /api/auth/me` | Admin account |
| Student dashboard | `/(student)` | Profile, recommendations, notifications, applications APIs | Student |
| Profile and edit profile | `/(student)/profile`, `/(student)/edit-profile` | `GET` / `PUT /api/profile` | Student |
| Scholarship discovery and details | `/(student)/discover`, `/(student)/scholarship/[id]` | `GET /api/scholarships`, `GET /api/scholarships/:id`; save endpoints | Student |
| Saved scholarships | Available through scholarship save actions; no dedicated saved-list route | `GET /api/scholarships/saved` | Student |
| Eligibility and recommendations | `/(student)/eligibility`, `/(student)/recommendations` | `/api/eligibility`; `/api/recommendations`; backend may call ML ranker | Student |
| Gap analyzer | `/(student)/gap-analyzer` | `GET /api/eligibility/:scholarshipId/gap-analysis` | Student |
| Documents and OCR results | `/(student)/documents`, `/(student)/document-verification` | `/api/documents`; backend calls `POST /ml/ocr/verify` | Student |
| Apply and application list | `/(student)/apply/[scholarshipId]`, `/(student)/applications` | `/api/applications` | Student |
| Application details and progress | `/(student)/application/[id]` | `GET /api/applications/:id` | Student |
| Notifications | `/(student)/notifications` | `/api/notifications` | Student |
| Chatbot and writing assistant | `/(student)/chatbot`, `/(student)/ai-assistant` | `/api/chat`; `/api/chat/writing-assistant` | Student |
| Student settings | `/(student)/settings` | Supabase Auth and profile APIs as needed | Student |
| Admin dashboard and analytics | `/(admin)`, `/(admin)/analytics` | `GET /api/admin/overview` | Admin |
| Student directory and details | `/(admin)/students`, `/(admin)/student/[id]` | `/api/admin/students` | Admin |
| Scholarship management | `/(admin)/scholarships`, `/(admin)/scholarship-form` | `/api/admin/scholarships` | Admin |
| Application queue and review | `/(admin)/applications`, `/(admin)/application/[id]` | `/api/admin/applications` | Admin |
| Admin activity queue | `/(admin)/notifications` | `GET /api/admin/applications?status=submitted` | Admin |

The root layout restores the session and redirects users according to their
profile role. Backend authorization remains the security boundary; hiding a
screen in the client is not sufficient access control.

## Backend API reference

All JSON responses use `{ "success": true, "data": ... }` unless the endpoint
is a health check. Authenticated endpoints expect the Supabase access token in
the `Authorization: Bearer <token>` header. Request bodies are validated with
Zod where applicable. Student-facing endpoints require authentication, enforce the student role,
and scope private records to the current user. Admin endpoints enforce the
admin role.

| Method and endpoint | Request | Response / purpose | Auth / role | Main data / ML |
|---|---|---|---|---|
| `GET /health` | None | Backend and ML reachability | Public | ML health check |
| `POST /api/auth/register` | `{ email, password, full_name, phone? }` | Creates student account | Public; rate-limited | Supabase Auth, `profiles` |
| `GET /api/auth/me` | None | Current authenticated identity | Authenticated | Supabase Auth, `profiles` |
| `GET /api/profile` | None | Current profile and completion | Authenticated | `profiles`, `student_details` |
| `PUT /api/profile` | Profile fields | Updates own profile | Authenticated | `profiles`, `student_details` |
| `GET /api/scholarships` | Optional search/filter query | Active scholarships with eligibility and saved state | Student | `scholarships`, `student_details`, `saved_scholarships` |
| `GET /api/scholarships/saved` | None | Current user's saved scholarships | Student | `saved_scholarships`, `scholarships` |
| `POST /api/scholarships/:id/save` | None | Save scholarship | Student | `saved_scholarships` |
| `DELETE /api/scholarships/:id/save` | None | Unsave scholarship | Student | `saved_scholarships` |
| `GET /api/scholarships/:id` | None | Scholarship and deterministic eligibility | Student | `scholarships`, `student_details` |
| `GET /api/eligibility` | None | Eligibility evaluation for active scholarships | Student | `student_details`, `scholarships` |
| `GET /api/eligibility/:scholarshipId` | None | Eligibility evaluation for one scholarship | Student | `student_details`, `scholarships` |
| `GET /api/eligibility/:scholarshipId/gap-analysis` | None | Met, missing, and unmet requirements | Student | `student_details`, `student_documents`, `scholarships` |
| `GET /api/recommendations` | None | Eligibility-first ranked recommendations | Student | `student_details`, `student_documents`, `scholarships`; ML `POST /ml/recommendations` when available |
| `GET /api/documents` | None | List own documents and verification results | Student | `student_documents`, `document_verification_results` |
| `POST /api/documents/upload` | Multipart `file`, `document_type` (`identity_proof`, `marksheet`, `income_certificate`) | Upload, OCR, and verification | Student | Storage, `student_documents`, `document_verification_results`; ML `POST /ml/ocr/verify` |
| `PUT /api/documents/:id/replace` | Multipart `file`, `document_type` | Replace editable own document | Student | Storage and document tables; ML OCR |
| `GET /api/documents/:id/signed-url` | None | Short-lived authorized file URL | Authenticated; ownership/admin checked | Private Storage, `student_documents` |
| `DELETE /api/documents/:id` | None | Delete an editable own document | Student | Storage, `student_documents` |
| `GET /api/applications` | None | List own applications | Student | `applications`, scholarships, documents, status history |
| `GET /api/applications/:id` | None | Own application details and history | Student | Applications, scholarships, documents, OCR, history |
| `POST /api/applications/draft` | `{ scholarship_id, statement_of_purpose?, answers?, document_ids? }` | Create or update draft | Student | Applications and application documents |
| `POST /api/applications/:id/submit` | None | Submit or resubmit application | Student | Atomic transition RPC, history, snapshots, notifications |
| `GET /api/notifications` | None | List own notifications | Student | `notifications` |
| `PATCH /api/notifications/:id/read` | None | Mark own notification read | Student | `notifications` |
| `GET /api/chat/history` | None | Current user's assistant history | Student | `chatbot_messages` |
| `POST /api/chat` | `{ message, language?, session_id? }` | Grounded scholarship response and sources | Authenticated (student flow); rate-limited | `scholarships`, `chatbot_messages`; local Ollama |
| `POST /api/chat/writing-assistant` | `{ scholarship_id?, task_type, prompt_question?, language? }` | Editable writing draft | Student; rate-limited | Own profile and optional `scholarships`; local Ollama |
| `GET /api/admin/overview` | None | Admin dashboard totals and aggregated trends | Admin | `profiles`, `scholarships`, `applications` |
| `GET /api/admin/students` | Optional `search` | Student directory | Admin | `profiles`, `student_details` |
| `GET /api/admin/students/:id` | None | Student, documents, and applications | Admin | Profiles, details, documents, applications |
| `GET /api/admin/scholarships` | None | List all scholarships | Admin | `scholarships` |
| `POST /api/admin/scholarships` | Scholarship fields | Create scholarship | Admin | `scholarships` |
| `PUT /api/admin/scholarships/:id` | Partial scholarship fields | Update scholarship | Admin | `scholarships` |
| `DELETE /api/admin/scholarships/:id` | Optional `?hard=true` | Deactivate by default; hard-delete is destructive and may cascade to related records | Admin | `scholarships`, related records |
| `GET /api/admin/applications` | Optional `status` | Application review queue | Admin | Applications, profiles, scholarships |
| `GET /api/admin/applications/:id` | None | Application, history, snapshots, OCR, student details | Admin | Applications, status history, snapshots, documents |
| `PATCH /api/admin/applications/:id/review` | `{ status, admin_comments?, requested_documents? }` | Review decision or request documents | Admin | Atomic transition RPC, history, snapshots, notifications |
| `PATCH /api/admin/documents/:id/verify` | `{ verification_status, reviewer_notes? }` | Admin approves or flags an uploaded document | Admin | Documents and verification results; notification |

The Ollama service and model are configured with `OLLAMA_BASE_URL` and
`OLLAMA_MODEL` in `backend/.env`; defaults are `http://127.0.0.1:11434` and
`llama3.2:3b`. Only the backend calls Ollama. The FastAPI service exposes
`GET /health`, `POST /ml/recommendations`, and
`POST /ml/ocr/verify`. It is intended for backend-to-ML traffic on the
configured `ML_SERVICE_URL`, not direct browser or phone access.

The chat assistant includes the signed-in student's `profiles` and
`student_details` fields and application names/status/dates in every request to
the configured local Ollama service. It retrieves up to six relevant active
scholarships when needed. It never sends other students' data, uploaded
documents/OCR, application answers, or reviewer comments. Speech transcription
runs through the device/browser recognizer; assistant replies can be spoken
using the device's English or Tamil voice.

## Known gaps to track

- Admin analytics currently show actual all-time application counts, status
  distribution, scholarship popularity, and submission trends. Date,
  institution, academic-year, and scholarship filters; institution and
  document-verification charts; and CSV exports are not implemented yet.
- There is no dedicated saved-scholarships screen, admin audit-log screen, or
  admin-specific notification feed; the current admin activity route shows
  newly submitted applications.
- The interface has existing loading/error/empty states, but a full visual
  redesign and end-to-end testing against a live Supabase project remain
  separate validation work.
