-- Dashboard "Learning Progress" showed 0 minutes every day.
--
-- timer_heatmap / timer_day_breakdown only read time_sessions (the manual
-- Start/Stop timer). That timer is no longer on the dashboard; time is now
-- counted automatically into user_daily_activity (whole app) and
-- user_skill_daily_time (per skill learn page) — see 20261118001.
--
-- Both functions keep their signatures and now read the automatic tables,
-- plus any old finished manual sessions so that history isn't lost:
--   - all skills: app time per day (same number as the Learning Tracker widget)
--   - one skill:  time on that skill's learn page per day
--   - breakdown:  time per skill on one day
-- `day` in the activity tables is the user's local date (sent by the client).

CREATE OR REPLACE FUNCTION public.timer_heatmap(p_skill_node_id uuid DEFAULT NULL)
RETURNS TABLE (day date, minutes int)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH src AS (
    -- automatic: whole app
    SELECT a.day, a.app_seconds AS seconds
      FROM user_daily_activity a
     WHERE a.user_id = auth.uid() AND p_skill_node_id IS NULL
    UNION ALL
    -- automatic: one skill
    SELECT t.day, t.seconds
      FROM user_skill_daily_time t
     WHERE t.user_id = auth.uid() AND t.skill_node_id = p_skill_node_id
    UNION ALL
    -- legacy manual sessions
    SELECT (s.started_at AT TIME ZONE 'Europe/Prague')::date, s.duration_seconds
      FROM time_sessions s
     WHERE s.user_id = auth.uid()
       AND s.ended_at IS NOT NULL
       AND (p_skill_node_id IS NULL OR s.skill_node_id = p_skill_node_id)
  )
  SELECT src.day, round(sum(src.seconds) / 60.0)::int AS minutes
    FROM src
   WHERE src.day > (now() AT TIME ZONE 'Europe/Prague')::date - 366
   GROUP BY src.day
  HAVING round(sum(src.seconds) / 60.0) > 0
   ORDER BY src.day;
$$;

CREATE OR REPLACE FUNCTION public.timer_day_breakdown(p_day date)
RETURNS TABLE (skill_node_id uuid, skill_name text, minutes int)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH src AS (
    SELECT t.skill_node_id, t.seconds
      FROM user_skill_daily_time t
     WHERE t.user_id = auth.uid() AND t.day = p_day
    UNION ALL
    SELECT s.skill_node_id, s.duration_seconds
      FROM time_sessions s
     WHERE s.user_id = auth.uid()
       AND s.ended_at IS NOT NULL
       AND (s.started_at AT TIME ZONE 'Europe/Prague')::date = p_day
  )
  SELECT src.skill_node_id, n.name, round(sum(src.seconds) / 60.0)::int AS minutes
    FROM src
    JOIN skill_nodes n ON n.id = src.skill_node_id
   GROUP BY src.skill_node_id, n.name
  HAVING round(sum(src.seconds) / 60.0) > 0
   ORDER BY minutes DESC;
$$;

-- CREATE OR REPLACE keeps the existing grants; repeated here to be explicit.
REVOKE ALL ON FUNCTION public.timer_heatmap(uuid)       FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.timer_day_breakdown(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.timer_heatmap(uuid)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.timer_day_breakdown(date) TO authenticated;
