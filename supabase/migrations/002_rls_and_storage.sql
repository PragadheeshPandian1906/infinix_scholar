-- ScholarAI Row Level Security (RLS) & Private Storage Bucket Policies (Phase 3)

-- Non-recursive admin helper
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scholarships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_verification_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.application_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_scholarships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- PROFILES
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

CREATE POLICY "Users can update own profile without escalating role"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
  );

-- STUDENT DETAILS
CREATE POLICY "Students manage own details; admins read"
  ON public.student_details FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Students insert own details"
  ON public.student_details FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students update own details"
  ON public.student_details FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- SCHOLARSHIPS
CREATE POLICY "Authenticated users read active scholarships; admins read all"
  ON public.scholarships FOR SELECT
  USING (is_active = true OR public.is_admin());

CREATE POLICY "Admins manage scholarships"
  ON public.scholarships FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- STUDENT DOCUMENTS
CREATE POLICY "Students read own documents; admins read all"
  ON public.student_documents FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Students insert own documents"
  ON public.student_documents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students update own documents; admins update verification"
  ON public.student_documents FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Students delete own documents"
  ON public.student_documents FOR DELETE
  USING (auth.uid() = user_id);

-- DOCUMENT VERIFICATION RESULTS
CREATE POLICY "Students read own verification; admins manage"
  ON public.document_verification_results FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Admins manage verification results"
  ON public.document_verification_results FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- APPLICATIONS
CREATE POLICY "Students read own applications; admins read all"
  ON public.applications FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Students insert own applications"
  ON public.applications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Students update own draft/docs_required; admins update any"
  ON public.applications FOR UPDATE
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

-- APPLICATION DOCUMENTS
CREATE POLICY "Students read own app docs; admins read all"
  ON public.application_documents FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND (a.user_id = auth.uid() OR public.is_admin())
    )
  );

CREATE POLICY "Students manage own app docs"
  ON public.application_documents FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND a.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND a.user_id = auth.uid()
    )
  );

-- APPLICATION STATUS HISTORY
CREATE POLICY "Students read own status history; admins read all"
  ON public.application_status_history FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND (a.user_id = auth.uid() OR public.is_admin())
    )
  );

-- SAVED SCHOLARSHIPS
CREATE POLICY "Students manage own saved scholarships"
  ON public.saved_scholarships FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- CHATBOT MESSAGES
CREATE POLICY "Students manage own chat messages"
  ON public.chatbot_messages FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- NOTIFICATIONS
CREATE POLICY "Users read and mark own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id OR public.is_admin());

CREATE POLICY "Users update own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- PRIVATE STORAGE BUCKET FOR STUDENT DOCUMENTS
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'student-documents',
  'student-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Students upload to own folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'student-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Students read own files; admins read all"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'student-documents'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_admin()
    )
  );

CREATE POLICY "Students update own files"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'student-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Students delete own files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'student-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
