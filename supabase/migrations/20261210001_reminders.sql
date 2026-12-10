-- Dashboard "Reminders" card
--
-- • user_reminders: your own reminders — text, optional date (+ optional time), optional skill.
--   Plain CRUD straight through RLS (owner only), no notifications: the date only sorts and
--   marks "overdue". Done = done_at set; done ones aren't shown on the card.
-- • my_dashboard_tasks(): the automatic items in one call —
--     assignment  (student) an assignment from your teacher with a due date that isn't handed in
--                 (or was returned), overdue or due within 14 days
--     to_review   (teacher) per class: submissions waiting for your review
--     requests    (teacher) per class: students asking to join
--   They have no checkbox: they disappear when handed in / reviewed / answered.
--
-- Needs 20261123001 (teacher_students) + 20261127001 (assignments). Idempotent.


-- ════════════════════════════════════════════════════════════════
-- OWN REMINDERS
-- ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.user_reminders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  skill_node_id uuid REFERENCES public.skill_nodes(id) ON DELETE SET NULL,
  -- the user's own calendar day / clock time (no time zone): "Friday 17:00" stays Friday 17:00
  due_date      date,
  due_time      time,
  done_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  CHECK (due_time IS NULL OR due_date IS NOT NULL)  -- a time needs a day
);
CREATE INDEX IF NOT EXISTS idx_user_reminders_open
  ON public.user_reminders(user_id, due_date) WHERE done_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_user_reminders_skill
  ON public.user_reminders(user_id, skill_node_id) WHERE done_at IS NULL;

ALTER TABLE public.user_reminders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_reminders_own ON public.user_reminders;
CREATE POLICY user_reminders_own ON public.user_reminders
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

-- a reminder can't be handed to someone else
CREATE OR REPLACE FUNCTION public.tg_user_reminders_owner()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.user_id := OLD.user_id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS user_reminders_owner ON public.user_reminders;
CREATE TRIGGER user_reminders_owner BEFORE UPDATE ON public.user_reminders
  FOR EACH ROW EXECUTE FUNCTION public.tg_user_reminders_owner();


-- ════════════════════════════════════════════════════════════════
-- AUTOMATIC ITEMS
-- ════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.my_dashboard_tasks()
RETURNS TABLE (
  kind          text,         -- 'assignment' | 'to_review' | 'requests'
  ref_id        uuid,         -- assignment id (assignment), else null
  title         text,         -- assignment title, else null
  skill_node_id uuid,
  skill_name    text,
  due_at        timestamptz,  -- assignment only
  status        text,         -- assignment: 'not_started' | 'returned'
  count         integer       -- to_review / requests
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH me AS (SELECT auth.uid() AS uid)

  -- student: assignments from my active teachers, not handed in yet (or returned)
  SELECT 'assignment', a.id, a.title, a.skill_node_id, sn.name, a.due_at,
         coalesce(s.status, 'not_started'), NULL::int
  FROM me
  JOIN public.teacher_students ts ON ts.student_id = me.uid AND ts.status = 'active'
  JOIN public.teach_assignments a ON a.teacher_id = ts.teacher_id AND a.skill_node_id = ts.skill_node_id
  JOIN public.skill_nodes sn ON sn.id = a.skill_node_id
  LEFT JOIN public.teach_submissions s ON s.assignment_id = a.id AND s.student_id = me.uid
  WHERE a.due_at IS NOT NULL
    AND a.due_at BETWEEN now() - interval '30 days' AND now() + interval '14 days'
    AND coalesce(s.status, 'not_started') IN ('not_started', 'returned')
    AND (a.audience = 'group' OR EXISTS (
      SELECT 1 FROM public.teach_assignment_students x WHERE x.assignment_id = a.id AND x.student_id = me.uid))

  UNION ALL

  -- teacher: per class, submissions waiting for review (current addressees only)
  SELECT 'to_review', NULL, NULL, a.skill_node_id, sn.name, NULL, NULL, count(*)::int
  FROM me
  JOIN public.teach_assignments a ON a.teacher_id = me.uid
  JOIN public.teach_submissions s ON s.assignment_id = a.id AND s.status = 'submitted'
  JOIN public.skill_nodes sn ON sn.id = a.skill_node_id
  WHERE public._teach_student_in_assignment(a.id, s.student_id)
  GROUP BY a.skill_node_id, sn.name

  UNION ALL

  -- teacher: per class, students asking to join
  SELECT 'requests', NULL, NULL, ts.skill_node_id, sn.name, NULL, NULL, count(*)::int
  FROM me
  JOIN public.teacher_students ts ON ts.teacher_id = me.uid AND ts.status = 'pending'
  JOIN public.skill_nodes sn ON sn.id = ts.skill_node_id
  GROUP BY ts.skill_node_id, sn.name;
$$;
REVOKE EXECUTE ON FUNCTION public.my_dashboard_tasks() FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.my_dashboard_tasks() TO authenticated;
