ALTER TABLE public.applications
  DROP CONSTRAINT IF EXISTS applications_status_check;

ALTER TABLE public.applications
  ADD CONSTRAINT applications_status_check CHECK (
    status IN (
      'draft',
      'submitted',
      'under_review',
      'documents_required',
      'resubmitted',
      'approved',
      'rejected'
    )
  );

ALTER TABLE public.applications
  ADD COLUMN IF NOT EXISTS requested_documents TEXT[] NOT NULL DEFAULT '{}';

INSERT INTO public.application_status_history (
  application_id,
  previous_status,
  new_status,
  changed_by,
  comment
)
SELECT a.id, NULL, 'draft', a.user_id, 'Application draft created'
FROM public.applications a
WHERE a.status = 'draft'
  AND NOT EXISTS (
    SELECT 1
    FROM public.application_status_history h
    WHERE h.application_id = a.id
      AND h.new_status = 'draft'
  );

CREATE OR REPLACE FUNCTION public.record_application_draft_creation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.application_status_history (
    application_id,
    previous_status,
    new_status,
    changed_by,
    comment
  )
  VALUES (
    NEW.id,
    NULL,
    'draft',
    NEW.user_id,
    'Application draft created'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_application_draft_created ON public.applications;
CREATE TRIGGER trg_application_draft_created
  AFTER INSERT ON public.applications
  FOR EACH ROW
  WHEN (NEW.status = 'draft')
  EXECUTE FUNCTION public.record_application_draft_creation();

CREATE TABLE IF NOT EXISTS public.application_submission_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id UUID NOT NULL REFERENCES public.applications(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version > 0),
  submission_status TEXT NOT NULL CHECK (submission_status IN ('submitted', 'resubmitted')),
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, version)
);

CREATE INDEX IF NOT EXISTS idx_application_snapshots_application
  ON public.application_submission_snapshots(application_id, version DESC);

ALTER TABLE public.application_submission_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Students and admins read application snapshots"
  ON public.application_submission_snapshots FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.applications a
      WHERE a.id = application_id
        AND (a.user_id = auth.uid() OR public.is_admin())
    )
  );

DROP POLICY IF EXISTS "Students insert own documents"
  ON public.student_documents;
DROP POLICY IF EXISTS "Students update own documents; admins update verification"
  ON public.student_documents;
DROP POLICY IF EXISTS "Students delete own documents"
  ON public.student_documents;

DROP POLICY IF EXISTS "Students insert own applications" ON public.applications;
DROP POLICY IF EXISTS "Students update own draft/docs_required; admins update any" ON public.applications;
DROP POLICY IF EXISTS "Admins update applications" ON public.applications;

DROP POLICY IF EXISTS "Students manage own app docs" ON public.application_documents;

DROP POLICY IF EXISTS "Students upload to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Students update own files" ON storage.objects;
DROP POLICY IF EXISTS "Students delete own files" ON storage.objects;

CREATE OR REPLACE FUNCTION public.transition_application_status(
  p_application_id UUID,
  p_expected_status TEXT,
  p_new_status TEXT,
  p_actor_id UUID,
  p_comment TEXT DEFAULT NULL,
  p_admin_comments TEXT DEFAULT NULL,
  p_risk_level TEXT DEFAULT NULL,
  p_requested_documents TEXT[] DEFAULT '{}',
  p_submission_snapshot JSONB DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  current_application public.applications%ROWTYPE;
  actor_role TEXT;
  scholarship_name TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Status changes must use the authorized application API'
      USING ERRCODE = '42501';
  END IF;

  SELECT role INTO actor_role
  FROM public.profiles
  WHERE id = p_actor_id;

  IF actor_role IS NULL THEN
    RAISE EXCEPTION 'Application actor not found'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO current_application
  FROM public.applications
  WHERE id = p_application_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT name INTO scholarship_name
  FROM public.scholarships
  WHERE id = current_application.scholarship_id;

  IF current_application.status <> p_expected_status THEN
    RAISE EXCEPTION 'Application status changed; refresh and try again'
      USING ERRCODE = '40001';
  END IF;

  IF actor_role = 'student' THEN
    IF current_application.user_id <> p_actor_id OR NOT (
      (current_application.status = 'draft' AND p_new_status = 'submitted')
      OR (current_application.status = 'documents_required' AND p_new_status = 'resubmitted')
    ) THEN
      RAISE EXCEPTION 'This student cannot make the requested application status change'
        USING ERRCODE = '42501';
    END IF;
  ELSIF actor_role = 'admin' THEN
    IF NOT (
      (current_application.status = 'submitted' AND p_new_status IN ('under_review', 'documents_required'))
      OR (current_application.status = 'under_review' AND p_new_status IN ('documents_required', 'approved', 'rejected'))
      OR (current_application.status = 'resubmitted' AND p_new_status = 'under_review')
    ) THEN
      RAISE EXCEPTION 'This admin status transition is not allowed'
        USING ERRCODE = '40001';
    END IF;

    IF p_new_status IN ('documents_required', 'rejected')
      AND NULLIF(BTRIM(p_admin_comments), '') IS NULL THEN
      RAISE EXCEPTION 'A comment is required for document requests and rejections'
        USING ERRCODE = '22023';
    END IF;
    IF p_new_status = 'documents_required'
      AND COALESCE(CARDINALITY(p_requested_documents), 0) = 0 THEN
      RAISE EXCEPTION 'Select at least one document to request'
        USING ERRCODE = '22023';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported application actor role'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.applications
  SET status = p_new_status,
      admin_comments = CASE
        WHEN actor_role = 'admin' AND p_admin_comments IS NOT NULL THEN p_admin_comments
        ELSE admin_comments
      END,
      reviewed_by = CASE WHEN actor_role = 'admin' THEN p_actor_id ELSE reviewed_by END,
      reviewed_at = CASE WHEN actor_role = 'admin' THEN NOW() ELSE reviewed_at END,
      requested_documents = CASE
        WHEN p_new_status = 'documents_required' THEN COALESCE(p_requested_documents, '{}')
        WHEN p_new_status = 'resubmitted' THEN '{}'
        ELSE requested_documents
      END,
      submitted_at = CASE
        WHEN p_new_status = 'submitted' THEN COALESCE(submitted_at, NOW())
        ELSE submitted_at
      END,
      risk_level = COALESCE(p_risk_level, risk_level)
  WHERE id = p_application_id;

  INSERT INTO public.application_status_history (
    application_id,
    previous_status,
    new_status,
    changed_by,
    comment
  )
  VALUES (
    p_application_id,
    current_application.status,
    p_new_status,
    p_actor_id,
    COALESCE(
      NULLIF(BTRIM(p_comment), ''),
      CASE
        WHEN p_new_status = 'submitted' THEN 'Application submitted by student'
        WHEN p_new_status = 'resubmitted' THEN 'Application resubmitted by student'
        ELSE 'Status changed to ' || REPLACE(p_new_status, '_', ' ')
      END
    )
  );

  IF p_new_status IN ('submitted', 'resubmitted') THEN
    IF p_submission_snapshot IS NULL THEN
      RAISE EXCEPTION 'A submission snapshot is required'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.application_submission_snapshots (
      application_id,
      version,
      submission_status,
      submitted_by,
      snapshot
    )
    SELECT
      p_application_id,
      COALESCE(MAX(version), 0) + 1,
      p_new_status,
      p_actor_id,
      p_submission_snapshot
    FROM public.application_submission_snapshots
    WHERE application_id = p_application_id;
  END IF;

  INSERT INTO public.notifications (
    user_id,
    type,
    title,
    message,
    related_scholarship_id,
    related_application_id
  )
  VALUES (
    current_application.user_id,
    CASE WHEN p_new_status = 'documents_required' THEN 'documents_required' ELSE 'application_status' END,
    'Application ' || UPPER(REPLACE(p_new_status, '_', ' ')) || ': ' || COALESCE(scholarship_name, 'Scholarship'),
    CASE
      WHEN p_new_status = 'submitted' THEN 'Your scholarship application has been submitted and is awaiting review.'
      WHEN p_new_status = 'resubmitted' THEN 'Your updated application has been resubmitted and is awaiting review.'
      WHEN p_new_status = 'documents_required' THEN
        COALESCE(NULLIF(BTRIM(p_admin_comments), ''), 'Additional documents are required.')
        || ' Requested documents: '
        || REGEXP_REPLACE(COALESCE(ARRAY_TO_STRING(p_requested_documents, ', '), ''), '_', ' ', 'g')
        || '.'
      WHEN p_new_status = 'approved' THEN
        'Your application review was approved in ScholarAI. This is not an external scholarship award decision.'
      WHEN p_new_status = 'rejected' THEN COALESCE(NULLIF(BTRIM(p_admin_comments), ''), 'Your application was not approved.')
      ELSE COALESCE(NULLIF(BTRIM(p_admin_comments), ''), 'Your application status is now ' || REPLACE(p_new_status, '_', ' ') || '.')
    END,
    current_application.scholarship_id,
    p_application_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.transition_application_status(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT[], JSONB)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transition_application_status(UUID, TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT[], JSONB)
  TO service_role;
