CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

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

CREATE TABLE IF NOT EXISTS public.student_additional_information (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  active_backlogs INTEGER NOT NULL DEFAULT 0 CHECK (active_backlogs >= 0),
  historical_backlogs INTEGER NOT NULL DEFAULT 0 CHECK (historical_backlogs >= 0),
  attendance_percentage NUMERIC(5,2) CHECK (attendance_percentage IS NULL OR (attendance_percentage >= 0 AND attendance_percentage <= 100)),
  family_members_count INTEGER CHECK (family_members_count IS NULL OR family_members_count > 0),
  earning_members_count INTEGER NOT NULL DEFAULT 0 CHECK (earning_members_count >= 0),
  dependents_count INTEGER NOT NULL DEFAULT 0 CHECK (dependents_count >= 0),
  siblings_studying_count INTEGER NOT NULL DEFAULT 0 CHECK (siblings_studying_count >= 0),
  monthly_household_expenses NUMERIC(12,2) CHECK (monthly_household_expenses IS NULL OR monthly_household_expenses >= 0),
  career_goals TEXT,
  leadership_experience TEXT,
  volunteer_experience TEXT,
  special_circumstances TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_student_additional_information_updated_at ON public.student_additional_information;
CREATE TRIGGER trg_student_additional_information_updated_at
  BEFORE UPDATE ON public.student_additional_information
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_student_additional_information_user_id
  ON public.student_additional_information(user_id);

CREATE TABLE IF NOT EXISTS public.student_semester_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  semester_number INTEGER NOT NULL CHECK (semester_number > 0),
  cgpa NUMERIC(4,2) NOT NULL CHECK (cgpa >= 0 AND cgpa <= 10),
  academic_year VARCHAR(20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, semester_number)
);

CREATE INDEX IF NOT EXISTS idx_student_semester_performance_user_semester
  ON public.student_semester_performance(user_id, semester_number);

CREATE TABLE IF NOT EXISTS public.student_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(40) NOT NULL CHECK (category IN ('Academic','Sports','Cultural','Technical','Leadership','Social Service','Other')),
  achievement_level VARCHAR(30) NOT NULL CHECK (achievement_level IN ('College','District','State','National','International','Certification / Grade')),
  achievement_year INTEGER NOT NULL CHECK (achievement_year >= 1900),
  description TEXT,
  certificate_path TEXT,
  verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','verified','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_student_achievements_updated_at ON public.student_achievements;
CREATE TRIGGER trg_student_achievements_updated_at
  BEFORE UPDATE ON public.student_achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_student_achievements_user_id
  ON public.student_achievements(user_id);

CREATE TABLE IF NOT EXISTS public.rule_assessment_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  application_id UUID REFERENCES public.applications(id) ON DELETE CASCADE,
  assessment_type VARCHAR(30) NOT NULL CHECK (assessment_type IN ('readiness','segmentation')),
  result JSONB NOT NULL,
  rule_version VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (application_id, assessment_type, rule_version)
);

CREATE INDEX IF NOT EXISTS idx_rule_assessment_student
  ON public.rule_assessment_results(student_id, assessment_type, created_at DESC);

ALTER TABLE public.student_additional_information ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_semester_performance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_assessment_results ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students manage own additional information; admins read" ON public.student_additional_information;
CREATE POLICY "Students manage own additional information; admins read"
  ON public.student_additional_information FOR ALL
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Students manage own semesters; admins read" ON public.student_semester_performance;
CREATE POLICY "Students manage own semesters; admins read"
  ON public.student_semester_performance FOR ALL
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Students manage own achievements; admins read" ON public.student_achievements;
CREATE POLICY "Students manage own achievements; admins read"
  ON public.student_achievements FOR ALL
  USING (auth.uid() = user_id OR public.is_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "Students read own assessments; admins read all" ON public.rule_assessment_results;
CREATE POLICY "Students read own assessments; admins read all"
  ON public.rule_assessment_results FOR SELECT
  USING (auth.uid() = student_id OR public.is_admin());

NOTIFY pgrst, 'reload schema';
