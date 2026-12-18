# ScholarAI Backend REST API Documentation

Base URL: `http://<HOST>:<PORT>` (default `http://127.0.0.1:5000`)

All protected endpoints require `Authorization: Bearer <supabase_access_token>`.

## Health
- `GET /health` — Backend health + ML service reachability check.

## Auth (`/api/auth`)
- `POST /api/auth/register` — Public student signup (`email`, `password`, `full_name`, optional `phone`). Accounts are confirmed immediately; no verification email is sent. Always assigns `role: 'student'`.
- `GET /api/auth/me` — Authenticated user profile & role.

## Profile (`/api/profile`)
- `GET /api/profile` — Fetch `profile`, `student_details`, and computed `profile_completion` (0–100).
- `PUT /api/profile` — Update personal, academic, financial, and achievement fields; recalculates `profile_completion`.

## Scholarships (`/api/scholarships`)
- `GET /api/scholarships` — Browse/search/filter (`search`, `category`, `minAmount`, `maxAmount`, `deadlineBefore`, `eligibleOnly`, `dataSource`) with deterministic eligibility summary.
- `GET /api/scholarships/saved` — Bookmarked scholarships.
- `POST /api/scholarships/:id/save` — Bookmark a scholarship.
- `DELETE /api/scholarships/:id/save` — Remove bookmark.
- `GET /api/scholarships/:id` — Scholarship details + criterion-by-criterion deterministic eligibility.

## Eligibility & Gap Analyzer (`/api/eligibility`)
- `GET /api/eligibility` — Deterministic eligibility across all active scholarships (`eligible`, `not_eligible`, `incomplete`).
- `GET /api/eligibility/:scholarshipId` — Detailed evaluation for one scholarship.
- `GET /api/eligibility/:scholarshipId/gap-analysis` — Exact unmet criteria, missing profile fields, missing documents, and safe next steps.

## Recommendations (`/api/recommendations`)
- `GET /api/recommendations` — Ranked scholarships via FastAPI ML service (`/ml/recommendations`) with transparent backend weighted fallback.

## Documents (`/api/documents`)
- `GET /api/documents` — List student documents + OCR verification results.
- `POST /api/documents/upload` — Multipart upload (`file`, `document_type`) -> private Supabase Storage + ML OCR check.
- `PUT /api/documents/:id/replace` — Replace document file and rerun OCR check.
- `GET /api/documents/:id/signed-url` — Short-lived (300s) signed URL for owner or admin.
- `DELETE /api/documents/:id` — Delete document from Storage & PostgreSQL.

## Applications (`/api/applications`)
- `GET /api/applications` — Student's applications with attached documents & status history.
- `POST /api/applications/draft` — Create/update draft (`scholarship_id`, `statement_of_purpose`, `answers`, `document_ids`) + compute rule-based risk indicator.
- `POST /api/applications/:id/submit` — Validate profile and SOP, then submit; supporting documents are optional initially and may be requested during review.

## AI Assistant (`/api/chat`)
- `GET /api/chat/history` — Conversation history.
- `POST /api/chat` — Grounded local Ollama RAG chatbot (`message`, `language`: `'en' | 'ta'`, optional `session_id`).
- `POST /api/chat/writing-assistant` — Editable grounded application draft generator (`task_type`, optional `scholarship_id`, `prompt_question`, `language`).

Configure `OLLAMA_BASE_URL` and `OLLAMA_MODEL` in `backend/.env` (defaults:
`http://127.0.0.1:11434` and `llama3.2:3b`). Start Ollama and pull the model
with `ollama pull llama3.2:3b`. Connection, timeout, and model errors are
returned as API errors rather than silently
replaced with a generic response.
Every chat prompt includes the authenticated student's own `profiles` and
`student_details` fields and application names/status/dates. The backend
rejects chat requests if `OLLAMA_BASE_URL` is not a loopback address. The
chatbot excludes other students' records, uploaded documents/OCR, application
answers, and reviewer comments.

## Notifications (`/api/notifications`)
- `GET /api/notifications` — Sync rule-based deadline/missing-doc/match alerts and return notifications.
- `PATCH /api/notifications/:id/read` — Mark notification as read.

## Admin (`/api/admin`, requires `role === 'admin'`)
- `GET /api/admin/overview` — KPI summary + analytics (status distribution, applications by scholarship, popular scholarships, trends).
- `GET /api/admin/students` — Search students.
- `GET /api/admin/students/:id` — Full student details, documents, and application history.
- `GET /api/admin/scholarships` — All scholarships (active & inactive).
- `POST /api/admin/scholarships` — Create scholarship.
- `PUT /api/admin/scholarships/:id` — Update scholarship.
- `DELETE /api/admin/scholarships/:id` — Deactivate (or `?hard=true` delete).
- `GET /api/admin/applications` — Filter applications by status.
- `GET /api/admin/applications/:id` — Detailed application + attached docs + OCR findings.
- `PATCH /api/admin/applications/:id/review` — Update status (`under_review`, `documents_required`, `approved`, `rejected`) + comments + notify student.
- `PATCH /api/admin/documents/:id/verify` — Manual admin verification (`verified`, `flagged`, `needs_review`, `rejected`) + reviewer notes.
