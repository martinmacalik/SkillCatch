-- Teach phase 2: the teacher's materials library
-- Spec: docs/superpowers/specs/2026-11-27-teach-classroom-design.md (section 6)
--
-- A material = title + kind + Learn-style blocks ({id, type, content}, same shapes as
-- skill_learning_blocks). Written once, shared with a class (teacher + skill) or with
-- picked students, or attached to an assignment ({kind:'material', material_id, title}).
--
-- Writes to teach_materials go straight through RLS (owner only — plain CRUD, no state
-- machine). Shares go through RPCs: they check the students and send notifications.
-- Needs migration 20261127001 (the _teach_* helpers). Idempotent.


-- ════════════════════════════════════════════════════════════════
-- TABLES
-- ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.teach_materials (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id    uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title         text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  kind          text NOT NULL DEFAULT 'lesson' CHECK (kind IN ('lesson', 'video', 'exercise')),
  skill_node_id uuid REFERENCES public.skill_nodes(id) ON DELETE SET NULL,  -- tag for filtering only
  blocks        jsonb NOT NULL DEFAULT '[]'::jsonb
                CHECK (jsonb_typeof(blocks) = 'array' AND jsonb_array_length(blocks) <= 50
                       AND pg_column_size(blocks) <= 200000),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_teach_materials_teacher ON public.teach_materials(teacher_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_teach_materials_skill ON public.teach_materials(skill_node_id);

-- student_id NULL = the whole class (teacher + skill)
CREATE TABLE IF NOT EXISTS public.teach_material_shares (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id   uuid NOT NULL REFERENCES public.teach_materials(id) ON DELETE CASCADE,
  skill_node_id uuid NOT NULL REFERENCES public.skill_nodes(id) ON DELETE CASCADE,
  student_id    uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at    timestamptz NOT NULL DEFAULT now()
);
-- a plain UNIQUE treats NULLs as different → coalesce so "whole class" can exist only once
CREATE UNIQUE INDEX IF NOT EXISTS uq_teach_material_shares
  ON public.teach_material_shares(material_id, skill_node_id,
     coalesce(student_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS idx_teach_material_shares_class ON public.teach_material_shares(skill_node_id);
CREATE INDEX IF NOT EXISTS idx_teach_material_shares_student ON public.teach_material_shares(student_id);

ALTER TABLE public.teach_materials       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teach_material_shares ENABLE ROW LEVEL SECURITY;

-- keep updated_at honest on every direct UPDATE
CREATE OR REPLACE FUNCTION public.tg_teach_materials_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  NEW.teacher_id := OLD.teacher_id;  -- ownership can't be handed over
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS teach_materials_touch ON public.teach_materials;
CREATE TRIGGER teach_materials_touch BEFORE UPDATE ON public.teach_materials
  FOR EACH ROW EXECUTE FUNCTION public.tg_teach_materials_touch();


-- ════════════════════════════════════════════════════════════════
-- WHO MAY READ A MATERIAL
-- ════════════════════════════════════════════════════════════════
--   its teacher
--   a student covered by a share (active link to that teacher in that skill;
--     whole-class share or one naming them)
--   a student who can see an assignment OF THE SAME TEACHER that attaches it
--     (same teacher: nobody can expose someone else's material by attaching its id)

CREATE OR REPLACE FUNCTION public.can_see_material(p_material uuid, p_uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teach_materials m
    WHERE m.id = p_material AND (
      m.teacher_id = p_uid
      OR EXISTS (
        SELECT 1 FROM public.teach_material_shares sh
        WHERE sh.material_id = m.id
          AND (sh.student_id IS NULL OR sh.student_id = p_uid)
          AND public._teach_active_link(m.teacher_id, p_uid, sh.skill_node_id) IS NOT NULL)
      OR EXISTS (
        SELECT 1 FROM public.teach_assignments a
        WHERE a.teacher_id = m.teacher_id
          AND a.attachments @> jsonb_build_array(jsonb_build_object('kind', 'material', 'material_id', m.id::text))
          AND public._teach_student_in_assignment(a.id, p_uid))
    )
  );
$$;
REVOKE EXECUTE ON FUNCTION public.can_see_material(uuid, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.can_see_material(uuid, uuid) TO authenticated;


-- ════════════════════════════════════════════════════════════════
-- RLS
-- ════════════════════════════════════════════════════════════════

DROP POLICY IF EXISTS teach_materials_select ON public.teach_materials;
CREATE POLICY teach_materials_select ON public.teach_materials
  FOR SELECT TO authenticated
  -- owner by column first: on INSERT … RETURNING the new row isn't visible yet to the
  -- function's snapshot, so can_see_material alone would reject your own fresh material
  USING (teacher_id = (SELECT auth.uid()) OR public.can_see_material(id, (SELECT auth.uid())));

DROP POLICY IF EXISTS teach_materials_insert ON public.teach_materials;
CREATE POLICY teach_materials_insert ON public.teach_materials
  FOR INSERT TO authenticated
  WITH CHECK (teacher_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS teach_materials_update ON public.teach_materials;
CREATE POLICY teach_materials_update ON public.teach_materials
  FOR UPDATE TO authenticated
  USING (teacher_id = (SELECT auth.uid()))
  WITH CHECK (teacher_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS teach_materials_delete ON public.teach_materials;
CREATE POLICY teach_materials_delete ON public.teach_materials
  FOR DELETE TO authenticated
  USING (teacher_id = (SELECT auth.uid()));

-- shares: the owner sees all of them, a student only the ones covering them. No direct writes.
DROP POLICY IF EXISTS teach_material_shares_select ON public.teach_material_shares;
CREATE POLICY teach_material_shares_select ON public.teach_material_shares
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR EXISTS (SELECT 1 FROM public.teach_materials m
               WHERE m.id = material_id AND m.teacher_id = (SELECT auth.uid()))
  );


-- ════════════════════════════════════════════════════════════════
-- NOTIFICATIONS + attachments keep the material's title
-- ════════════════════════════════════════════════════════════════

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'skill_approved', 'skill_rejected',
    'license_approved', 'license_rejected',
    'student_request', 'student_accepted',
    'assignment_new', 'assignment_submitted', 'assignment_reviewed', 'assignment_comment',
    'material_shared'
  ));

-- same as in 20261127001, but a material item now also keeps its title (shown on the chip)
CREATE OR REPLACE FUNCTION public._teach_clean_attachments(p jsonb, p_prefix text)
RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = ''
AS $$
  SELECT coalesce(jsonb_agg(item ORDER BY ord), '[]'::jsonb)
  FROM (
    SELECT ord,
      CASE e->>'kind'
        WHEN 'file' THEN jsonb_build_object(
          'kind', 'file', 'path', e->>'path',
          'name', left(coalesce(e->>'name', 'file'), 200),
          'mime', left(coalesce(e->>'mime', ''), 100),
          'size', coalesce((e->>'size')::bigint, 0))
        WHEN 'link' THEN jsonb_strip_nulls(jsonb_build_object(
          'kind', 'link', 'url', left(e->>'url', 2000), 'title', left(e->>'title', 200)))
        WHEN 'material' THEN jsonb_build_object(
          'kind', 'material', 'material_id', lower(e->>'material_id'),
          'title', left(coalesce(e->>'title', 'Material'), 120))
      END AS item
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p) = 'array' THEN p ELSE '[]'::jsonb END)
         WITH ORDINALITY AS t(e, ord)
    WHERE (e->>'kind' = 'file' AND e->>'path' LIKE p_prefix || '%' AND e->>'path' NOT LIKE '%..%'
                               AND coalesce(e->>'size', '0') ~ '^[0-9]{1,12}$')
       OR (e->>'kind' = 'link' AND e->>'url' ~* '^https?://[^\s]+$')
       OR (e->>'kind' = 'material' AND e->>'material_id' ~* '^[0-9a-f-]{36}$')
    ORDER BY ord
    LIMIT 10
  ) x;
$$;
REVOKE EXECUTE ON FUNCTION public._teach_clean_attachments(jsonb, text) FROM PUBLIC, anon, authenticated;


-- ════════════════════════════════════════════════════════════════
-- RPC
-- ════════════════════════════════════════════════════════════════

-- p_student_ids empty / NULL = the whole class; otherwise one share per picked student
CREATE OR REPLACE FUNCTION public.share_material(p_material uuid, p_skill uuid, p_student_ids uuid[])
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_sid   uuid;
  v_whole boolean := coalesce(array_length(p_student_ids, 1), 0) = 0;
  v_before uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.teach_materials WHERE id = p_material AND teacher_id = v_uid) THEN
    RAISE EXCEPTION 'material not found';
  END IF;
  IF NOT public._teach_licensed(v_uid, p_skill) THEN RAISE EXCEPTION 'not licensed for this skill'; END IF;
  IF NOT v_whole THEN
    FOREACH v_sid IN ARRAY p_student_ids LOOP
      IF public._teach_active_link(v_uid, v_sid, p_skill) IS NULL THEN
        RAISE EXCEPTION 'not your student in this skill';
      END IF;
    END LOOP;
  END IF;

  -- who could already see it through a share in this class (to notify only the new ones)
  SELECT coalesce(array_agg(ts.student_id), '{}') INTO v_before
  FROM public.teacher_students ts
  WHERE ts.teacher_id = v_uid AND ts.skill_node_id = p_skill AND ts.status = 'active'
    AND EXISTS (SELECT 1 FROM public.teach_material_shares sh
                WHERE sh.material_id = p_material AND sh.skill_node_id = p_skill
                  AND (sh.student_id IS NULL OR sh.student_id = ts.student_id));

  IF v_whole THEN
    INSERT INTO public.teach_material_shares (material_id, skill_node_id, student_id)
    VALUES (p_material, p_skill, NULL)
    ON CONFLICT DO NOTHING;
  ELSE
    INSERT INTO public.teach_material_shares (material_id, skill_node_id, student_id)
    SELECT p_material, p_skill, unnest(p_student_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.notifications (user_id, type, data)
  SELECT ts.student_id, 'material_shared', jsonb_build_object(
           'material_id', m.id, 'title', m.title,
           'skill_node_id', p_skill, 'skill_name', sn.name,
           'other_name', public._teach_name(v_uid))
  FROM public.teacher_students ts
  JOIN public.teach_materials m ON m.id = p_material
  JOIN public.skill_nodes sn ON sn.id = p_skill
  WHERE ts.teacher_id = v_uid AND ts.skill_node_id = p_skill AND ts.status = 'active'
    AND NOT (ts.student_id = ANY (v_before))
    AND (v_whole OR ts.student_id = ANY (p_student_ids));
END;
$$;

CREATE OR REPLACE FUNCTION public.unshare_material(p_share uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.teach_material_shares sh
  USING public.teach_materials m
  WHERE sh.id = p_share AND m.id = sh.material_id AND m.teacher_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'share not found'; END IF;
END;
$$;

-- one material's shares (editor's "Shared with" list)
CREATE OR REPLACE FUNCTION public.material_shares(p_material uuid)
RETURNS TABLE (id uuid, skill_node_id uuid, skill_name text, student_id uuid, student_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT sh.id, sh.skill_node_id, sn.name, sh.student_id,
         CASE WHEN sh.student_id IS NOT NULL THEN public._teach_name(sh.student_id) END
  FROM public.teach_material_shares sh
  JOIN public.teach_materials m ON m.id = sh.material_id
  JOIN public.skill_nodes sn ON sn.id = sh.skill_node_id
  WHERE sh.material_id = p_material AND m.teacher_id = auth.uid()
  ORDER BY sn.name, sh.student_id NULLS FIRST;
$$;

-- one class's shared materials (class page "Materials" tab)
CREATE OR REPLACE FUNCTION public.class_materials(p_skill uuid)
RETURNS TABLE (material_id uuid, title text, kind text, share_id uuid, student_id uuid, student_name text, shared_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT m.id, m.title, m.kind, sh.id, sh.student_id,
         CASE WHEN sh.student_id IS NOT NULL THEN public._teach_name(sh.student_id) END,
         sh.created_at
  FROM public.teach_material_shares sh
  JOIN public.teach_materials m ON m.id = sh.material_id
  WHERE sh.skill_node_id = p_skill AND m.teacher_id = auth.uid()
  ORDER BY sh.created_at DESC;
$$;

-- the caller's materials in one skill, from any of their active teachers (student side)
CREATE OR REPLACE FUNCTION public.my_materials(p_skill uuid)
RETURNS TABLE (id uuid, teacher_id uuid, title text, kind text, shared_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT m.id, m.teacher_id, m.title, m.kind, max(sh.created_at)
  FROM public.teach_material_shares sh
  JOIN public.teach_materials m ON m.id = sh.material_id
  WHERE sh.skill_node_id = p_skill
    AND (sh.student_id IS NULL OR sh.student_id = auth.uid())
    AND public._teach_active_link(m.teacher_id, auth.uid(), p_skill) IS NOT NULL
  GROUP BY m.id
  ORDER BY max(sh.created_at) DESC;
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.share_material(uuid, uuid, uuid[])',
    'public.unshare_material(uuid)',
    'public.material_shares(uuid)',
    'public.class_materials(uuid)',
    'public.my_materials(uuid)'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END $$;
