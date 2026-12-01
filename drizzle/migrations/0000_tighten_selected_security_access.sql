-- Remove the public first-signup administrator bootstrap while preserving the existing administrator account.
DROP TRIGGER IF EXISTS on_auth_user_created_bootstrap_admin ON auth.users;
CREATE OR REPLACE FUNCTION public.bootstrap_first_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.bootstrap_first_admin() FROM PUBLIC, anon, authenticated;

-- Challenge content is available only to paid members and administrators.
DROP POLICY IF EXISTS "Anyone signed in can view days" ON public.challenge_days;
DROP POLICY IF EXISTS "Admins manage days" ON public.challenge_days;
CREATE POLICY "Enrolled users and admins read challenge days"
ON public.challenge_days FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR EXISTS (
    SELECT 1 FROM public.challenge_enrollments ce
    WHERE ce.challenge_slug = challenge_days.challenge_slug
      AND ce.user_id = (SELECT auth.uid())
  )
);
CREATE POLICY "Admins insert challenge days"
ON public.challenge_days FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins update challenge days"
ON public.challenge_days FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete challenge days"
ON public.challenge_days FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

DROP POLICY IF EXISTS "Anyone signed in can view weeks" ON public.challenge_weeks;
DROP POLICY IF EXISTS "Admins manage weeks" ON public.challenge_weeks;
CREATE POLICY "Enrolled users and admins read challenge weeks"
ON public.challenge_weeks FOR SELECT TO authenticated
USING (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR EXISTS (
    SELECT 1 FROM public.challenge_enrollments ce
    WHERE ce.challenge_slug = challenge_weeks.challenge_slug
      AND ce.user_id = (SELECT auth.uid())
  )
);
CREATE POLICY "Admins insert challenge weeks"
ON public.challenge_weeks FOR INSERT TO authenticated
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins update challenge weeks"
ON public.challenge_weeks FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete challenge weeks"
ON public.challenge_weeks FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Challenge membership cannot be self-created without a successful payment.
DROP POLICY IF EXISTS "Users manage their own challenge enrollment" ON public.challenge_enrollments;
CREATE POLICY "Users read own challenge enrollment"
ON public.challenge_enrollments FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()));
CREATE POLICY "Paid users and admins create challenge enrollments"
ON public.challenge_enrollments FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.payments p
      WHERE p.user_id = (SELECT auth.uid())
        AND p.status IN ('verified', 'paid', 'succeeded')
        AND (
          p.challenge_slug = challenge_enrollments.challenge_slug
          OR EXISTS (
            SELECT 1 FROM public.courses c
            WHERE c.id = p.course_id
              AND c.challenge_slug = challenge_enrollments.challenge_slug
          )
        )
    )
  )
);
CREATE POLICY "Admins update challenge enrollments"
ON public.challenge_enrollments FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete challenge enrollments"
ON public.challenge_enrollments FOR DELETE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE OR REPLACE FUNCTION public.lock_challenge_enrollment_start()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.started_at := now();
  ELSIF NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    NEW.started_at := OLD.started_at;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS lock_challenge_enrollment_start ON public.challenge_enrollments;
CREATE TRIGGER lock_challenge_enrollment_start
BEFORE INSERT OR UPDATE ON public.challenge_enrollments
FOR EACH ROW EXECUTE FUNCTION public.lock_challenge_enrollment_start();

-- Challenge progress must belong to a real enrolled day and use a server timestamp.
DROP POLICY IF EXISTS "Users manage their own challenge progress" ON public.challenge_progress;
CREATE POLICY "Enrolled users manage their own challenge progress"
ON public.challenge_progress FOR ALL TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.challenge_enrollments ce
    WHERE ce.user_id = (SELECT auth.uid())
      AND ce.challenge_slug = challenge_progress.challenge_slug
  )
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.challenge_enrollments ce
    WHERE ce.user_id = (SELECT auth.uid())
      AND ce.challenge_slug = challenge_progress.challenge_slug
  )
);
CREATE OR REPLACE FUNCTION public.enforce_challenge_progress_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _started_at timestamptz;
  _unlock_offset integer;
BEGIN
  IF NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Progress can only be changed by its owner';
  END IF;

  SELECT ce.started_at INTO _started_at
  FROM public.challenge_enrollments ce
  WHERE ce.user_id = NEW.user_id
    AND ce.challenge_slug = NEW.challenge_slug;
  IF _started_at IS NULL THEN
    RAISE EXCEPTION 'Challenge enrollment is required';
  END IF;

  SELECT d.unlock_offset_days INTO _unlock_offset
  FROM public.challenge_days d
  WHERE d.challenge_slug = NEW.challenge_slug
    AND d.day_number = NEW.day_number;
  IF _unlock_offset IS NULL THEN
    RAISE EXCEPTION 'Challenge day does not exist';
  END IF;
  IF now() < _started_at + make_interval(days => _unlock_offset) THEN
    RAISE EXCEPTION 'Challenge day is not unlocked yet';
  END IF;

  IF TG_OP = 'INSERT' OR NEW.completed_at IS DISTINCT FROM OLD.completed_at THEN
    NEW.completed_at := now();
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS enforce_challenge_progress_integrity ON public.challenge_progress;
CREATE TRIGGER enforce_challenge_progress_integrity
BEFORE INSERT OR UPDATE ON public.challenge_progress
FOR EACH ROW EXECUTE FUNCTION public.enforce_challenge_progress_integrity();

-- Enrollment lookups cannot be used to probe another learner, and revoked rows do not grant access.
CREATE OR REPLACE FUNCTION private.is_enrolled(_course_id uuid, _user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (_user_id = auth.uid() OR private.has_role(auth.uid(), 'admin'::public.app_role))
    AND EXISTS (
      SELECT 1 FROM public.enrollments e
      WHERE e.course_id = _course_id
        AND e.user_id = _user_id
        AND e.status IN ('active', 'completed')
    )
$$;

DROP POLICY IF EXISTS "Users update own enrollment" ON public.enrollments;
DROP POLICY IF EXISTS "Users create own enrollment with payment" ON public.enrollments;
DROP POLICY IF EXISTS "Admins insert enrollments" ON public.enrollments;
CREATE POLICY "Users and admins create enrollments"
ON public.enrollments FOR INSERT TO authenticated
WITH CHECK (
  (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.courses c
      WHERE c.id = enrollments.course_id
        AND COALESCE(c.discount_price, c.price) = 0
    )
  )
);
CREATE POLICY "Admins update enrollments"
ON public.enrollments FOR UPDATE TO authenticated
USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Booking requests from the public must start in pending review.
DROP POLICY IF EXISTS "Anyone can create a booking" ON public.bookings;
CREATE POLICY "Anyone can create a booking"
ON public.bookings FOR INSERT TO anon, authenticated
WITH CHECK (
  status = 'pending'
  AND char_length(btrim(name)) BETWEEN 1 AND 200
  AND char_length(btrim(email)) BETWEEN 3 AND 255
  AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  AND char_length(COALESCE(phone, '')) <= 50
  AND char_length(COALESCE(topic, '')) <= 500
  AND char_length(COALESCE(notes, '')) <= 5000
  AND preferred_date >= (CURRENT_DATE - INTERVAL '1 day')
  AND char_length(btrim(preferred_time)) BETWEEN 1 AND 50
);

-- Post authors may edit their posts, but only administrators may change pin status.
CREATE OR REPLACE FUNCTION public.prevent_non_admin_post_pin_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.pinned IS DISTINCT FROM OLD.pinned
     AND NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only administrators can change post pin status';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS prevent_non_admin_post_pin_change ON public.community_posts;
CREATE TRIGGER prevent_non_admin_post_pin_change
BEFORE UPDATE ON public.community_posts
FOR EACH ROW EXECUTE FUNCTION public.prevent_non_admin_post_pin_change();