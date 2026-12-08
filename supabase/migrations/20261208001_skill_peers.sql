-- Learn page: "Also learning" widget — other people who have this skill in their
-- watchlist / learning / dormant column.
--
-- user_skills RLS only lets a user read their own rows, so the list comes from a
-- SECURITY DEFINER function. It returns only rows with visibility = 'public'
-- (default) and never the caller themselves. Learned users are left out on purpose:
-- the widget is about people still on the way.

CREATE OR REPLACE FUNCTION public.get_skill_peers(p_skill_node_id uuid, p_limit int DEFAULT 20)
RETURNS TABLE (
  user_id     uuid,
  first_name  text,
  last_name   text,
  username    text,
  avatar_url  text,
  status      text,
  total_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT us.user_id, p.first_name, p.last_name, p.username, p.avatar_url, us.status,
         count(*) OVER () AS total_count
  FROM public.user_skills us
  JOIN public.profiles p ON p.id = us.user_id
  WHERE us.skill_node_id = p_skill_node_id
    AND us.status IN ('watchlist', 'learning', 'dormant')
    AND us.visibility = 'public'
    AND us.user_id <> auth.uid()
  ORDER BY CASE us.status WHEN 'learning' THEN 0 WHEN 'watchlist' THEN 1 ELSE 2 END,
           us.last_opened_at DESC NULLS LAST,
           us.created_at DESC
  LIMIT least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

REVOKE ALL ON FUNCTION public.get_skill_peers(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_skill_peers(uuid, int) TO authenticated;
