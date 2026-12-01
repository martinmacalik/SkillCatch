-- Teach phase 3: extras
-- Spec: docs/superpowers/specs/2026-11-27-teach-classroom-design.md (section 7)
--
--   1. XP for a finished assignment: review_submission(..., 'done') pays award_xp once per
--      submission ('assignment_done', submission id → the once-per-reference index).
--   2. Due reminders: pg_cron runs teach_send_due_reminders() every hour. A student who
--      hasn't handed in (no submission, or it was returned) gets 'assignment_due_soon'
--      within 24 h of the due date. Once per student and due date.
--   3. class_gradebook(skill): students × assignments with the state of every cell.
--
-- Needs 20261127001 (the _teach_* helpers) and 20261129001 (material_shared). Idempotent.


-- ════════════════════════════════════════════════════════════════
-- NOTIFICATIONS
-- ════════════════════════════════════════════════════════════════

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'skill_approved', 'skill_rejected',
    'license_approved', 'license_rejected',
    'student_request', 'student_accepted',
    'assignment_new', 'assignment_submitted', 'assignment_reviewed', 'assignment_comment',
    'material_shared',
    'assignment_due_soon'
  ));


-- ════════════════════════════════════════════════════════════════
-- 1. XP FOR A FINISHED ASSIGNMENT
-- ════════════════════════════════════════════════════════════════
-- Same as in 20261127001, plus award_xp on 'done'. 'done' is final (submit_assignment refuses
-- it), and award_xp skips a repeated (user, reason, reference), so it pays exactly once.

CREATE OR REPLACE FUNCTION public.review_submission(p_submission_id uuid, p_decision text, p_comment text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_comment text := coalesce(trim(p_comment), '');
  v_xp      constant integer := 25;  -- about a 25-minute focused session
  s         public.teach_submissions%ROWTYPE;
BEGIN
  SELECT sub.* INTO s FROM public.teach_submissions sub
  JOIN public.teach_assignments a ON a.id = sub.assignment_id
  WHERE sub.id = p_submission_id AND a.teacher_id = v_uid
  FOR UPDATE OF sub;
  IF NOT FOUND THEN RAISE EXCEPTION 'submission not found'; END IF;
  IF NOT public._teach_student_in_assignment(s.assignment_id, s.student_id) THEN
    RAISE EXCEPTION 'student is no longer in this assignment';
  END IF;
  IF s.status <> 'submitted' THEN RAISE EXCEPTION 'nothing to review'; END IF;
  IF p_decision NOT IN ('done', 'returned') THEN RAISE EXCEPTION 'bad decision'; END IF;
  IF p_decision = 'returned' AND v_comment = '' THEN RAISE EXCEPTION 'say what to fix'; END IF;

  UPDATE public.teach_submissions SET status = p_decision, reviewed_at = now() WHERE id = s.id;
  INSERT INTO public.teach_submission_entries (submission_id, author_id, kind, decision, body)
  VALUES (s.id, v_uid, 'review', p_decision, v_comment);

  IF p_decision = 'done' THEN
    PERFORM public.award_xp(s.student_id, v_xp, 'assignment_done', s.id);
  END IF;

  PERFORM public._teach_notify(s.student_id, 'assignment_reviewed', s.assignment_id, v_uid,
    jsonb_build_object('decision', p_decision)
    || CASE WHEN p_decision = 'done' THEN jsonb_build_object('xp', v_xp) ELSE '{}'::jsonb END);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.review_submission(uuid, text, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.review_submission(uuid, text, text) TO authenticated;


-- ════════════════════════════════════════════════════════════════
-- 2. DUE REMINDERS (pg_cron, hourly)
-- ════════════════════════════════════════════════════════════════

-- who was reminded about which due date: a moved deadline gets its own reminder
CREATE TABLE IF NOT EXISTS public.teach_due_reminders (
  assignment_id uuid NOT NULL REFERENCES public.teach_assignments(id) ON DELETE CASCADE,
  student_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  due_at        timestamptz NOT NULL,
  sent_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (assignment_id, student_id, due_at)
);
-- internal bookkeeping only: RLS on with no policies = no client access
ALTER TABLE public.teach_due_reminders ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.teach_send_due_reminders()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
  r       record;
BEGIN
  -- the primary key makes "once per student and due date" hold even if two runs overlap:
  -- only rows that were really inserted come back, and only those get a notification
  FOR r IN
    INSERT INTO public.teach_due_reminders (assignment_id, student_id, due_at)
    SELECT a.id, ts.student_id, a.due_at
    FROM public.teach_assignments a
    JOIN public.teacher_students ts
      ON ts.teacher_id = a.teacher_id AND ts.skill_node_id = a.skill_node_id AND ts.status = 'active'
    LEFT JOIN public.teach_submissions s ON s.assignment_id = a.id AND s.student_id = ts.student_id
    WHERE a.due_at > now() AND a.due_at <= now() + interval '24 hours'
      AND (a.audience = 'group' OR EXISTS (
        SELECT 1 FROM public.teach_assignment_students x
        WHERE x.assignment_id = a.id AND x.student_id = ts.student_id))
      AND (s.id IS NULL OR s.status = 'returned')   -- nothing handed in, or it has to be fixed
    ON CONFLICT DO NOTHING
    RETURNING assignment_id, student_id, due_at
  LOOP
    PERFORM public._teach_notify(r.student_id, 'assignment_due_soon', r.assignment_id,
      (SELECT a.teacher_id FROM public.teach_assignments a WHERE a.id = r.assignment_id),
      jsonb_build_object('due_at', r.due_at));
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
-- only pg_cron (runs as postgres) calls it
REVOKE EXECUTE ON FUNCTION public.teach_send_due_reminders() FROM PUBLIC, anon, authenticated;

CREATE EXTENSION IF NOT EXISTS pg_cron;

-- cron.schedule with an existing job name replaces that job → safe to run again
SELECT cron.schedule('teach-due-reminders', '0 * * * *', 'SELECT public.teach_send_due_reminders()');


-- ════════════════════════════════════════════════════════════════
-- 3. GRADEBOOK: students × assignments
-- ════════════════════════════════════════════════════════════════
-- One row per (assignment, current addressee). A missing pair = the student isn't an
-- addressee of that assignment (picked-students audience). Left/removed students are
-- not shown: the table is about the class as it is now.

CREATE OR REPLACE FUNCTION public.class_gradebook(p_skill_node_id uuid)
RETURNS TABLE (assignment_id uuid, student_id uuid, state text, submission_id uuid, late boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT a.id, ts.student_id, coalesce(s.status, 'not_started'), s.id,
    -- same rule as assignment_progress: the first hand-in decides; newcomers who joined
    -- after the due date are never late
    (a.due_at IS NOT NULL AND coalesce(s.status, '') <> 'done'
      AND a.due_at < coalesce(s.first_submitted_at, now())
      AND coalesce(ts.responded_at, ts.created_at) < a.due_at)
  FROM public.teach_assignments a
  JOIN public.teacher_students ts
    ON ts.teacher_id = a.teacher_id AND ts.skill_node_id = a.skill_node_id AND ts.status = 'active'
  LEFT JOIN public.teach_submissions s ON s.assignment_id = a.id AND s.student_id = ts.student_id
  WHERE a.teacher_id = auth.uid() AND a.skill_node_id = p_skill_node_id
    AND (a.audience = 'group' OR EXISTS (
      SELECT 1 FROM public.teach_assignment_students x
      WHERE x.assignment_id = a.id AND x.student_id = ts.student_id));
$$;
REVOKE EXECUTE ON FUNCTION public.class_gradebook(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.class_gradebook(uuid) TO authenticated;
