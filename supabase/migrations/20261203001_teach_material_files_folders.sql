-- Teach materials, part 2: uploaded files + Drive-like folders
--
-- • A material can now be an uploaded FILE (kind = 'file'): video, PDF, docx, pptx, txt…
--   The file lives in the private bucket teach-materials at {teacher_id}/{uuid}.{ext};
--   whoever may read the material row (can_see_material) may read its file.
-- • Folders: teach_material_folders is a tree (parent_id), owner only. A material sits
--   in one folder (folder_id NULL = the library root). Deleting a folder deletes what's
--   inside (like Drive) — the client removes the files via delete_material_folder's result.
--
-- Needs 20261129001 (teach_materials, can_see_material). Idempotent.


-- ════════════════════════════════════════════════════════════════
-- FOLDERS
-- ════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.teach_material_folders (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id  uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id   uuid REFERENCES public.teach_material_folders(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_teach_material_folders_teacher ON public.teach_material_folders(teacher_id, parent_id);
CREATE INDEX IF NOT EXISTS idx_teach_material_folders_parent  ON public.teach_material_folders(parent_id);

ALTER TABLE public.teach_material_folders ENABLE ROW LEVEL SECURITY;

-- owner can't change; the parent must be the same teacher's folder; no cycles
CREATE OR REPLACE FUNCTION public.tg_teach_material_folders_check()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_cur   uuid := NEW.parent_id;
  v_depth int  := 0;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    NEW.teacher_id := OLD.teacher_id;
    NEW.updated_at := now();
  END IF;
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teach_material_folders WHERE id = NEW.parent_id AND teacher_id = NEW.teacher_id
  ) THEN
    RAISE EXCEPTION 'folder not found';
  END IF;
  WHILE v_cur IS NOT NULL LOOP
    IF v_cur = NEW.id THEN RAISE EXCEPTION 'a folder cannot go inside itself'; END IF;
    v_depth := v_depth + 1;
    IF v_depth > 20 THEN RAISE EXCEPTION 'folders are nested too deep'; END IF;
    SELECT parent_id INTO v_cur FROM public.teach_material_folders WHERE id = v_cur;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS teach_material_folders_check ON public.teach_material_folders;
CREATE TRIGGER teach_material_folders_check BEFORE INSERT OR UPDATE ON public.teach_material_folders
  FOR EACH ROW EXECUTE FUNCTION public.tg_teach_material_folders_check();

DROP POLICY IF EXISTS teach_material_folders_all ON public.teach_material_folders;
CREATE POLICY teach_material_folders_all ON public.teach_material_folders
  FOR ALL TO authenticated
  USING (teacher_id = (SELECT auth.uid()))
  WITH CHECK (teacher_id = (SELECT auth.uid()));


-- ════════════════════════════════════════════════════════════════
-- MATERIALS: folder + file columns
-- ════════════════════════════════════════════════════════════════

ALTER TABLE public.teach_materials
  ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.teach_material_folders(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS file_path text,
  ADD COLUMN IF NOT EXISTS file_name text,
  ADD COLUMN IF NOT EXISTS file_mime text,
  ADD COLUMN IF NOT EXISTS file_size bigint;

CREATE INDEX IF NOT EXISTS idx_teach_materials_folder ON public.teach_materials(folder_id);
CREATE INDEX IF NOT EXISTS idx_teach_materials_file   ON public.teach_materials(file_path) WHERE file_path IS NOT NULL;

ALTER TABLE public.teach_materials DROP CONSTRAINT IF EXISTS teach_materials_kind_check;
ALTER TABLE public.teach_materials ADD CONSTRAINT teach_materials_kind_check
  CHECK (kind IN ('lesson', 'video', 'exercise', 'file'));

-- a file material has a file in the teacher's own folder of the bucket; others have none
ALTER TABLE public.teach_materials DROP CONSTRAINT IF EXISTS teach_materials_file_check;
ALTER TABLE public.teach_materials ADD CONSTRAINT teach_materials_file_check
  CHECK (
    (kind = 'file') = (file_path IS NOT NULL)
    AND (file_path IS NULL OR (
      file_path LIKE teacher_id::text || '/%' AND file_path NOT LIKE '%..%'
      AND char_length(file_path) <= 300
      AND file_name IS NOT NULL AND char_length(file_name) BETWEEN 1 AND 200
      AND char_length(coalesce(file_mime, '')) <= 100
      AND coalesce(file_size, 0) >= 0))
  );

-- the folder must be the teacher's own
CREATE OR REPLACE FUNCTION public.tg_teach_materials_folder()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.folder_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teach_material_folders WHERE id = NEW.folder_id AND teacher_id = NEW.teacher_id
  ) THEN
    RAISE EXCEPTION 'folder not found';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS teach_materials_folder ON public.teach_materials;
CREATE TRIGGER teach_materials_folder BEFORE INSERT OR UPDATE OF folder_id ON public.teach_materials
  FOR EACH ROW EXECUTE FUNCTION public.tg_teach_materials_folder();

-- touch trigger from 20261129001, now also: the file can't be swapped after upload,
-- and a material can't turn into / out of a file
CREATE OR REPLACE FUNCTION public.tg_teach_materials_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  NEW.teacher_id := OLD.teacher_id;  -- ownership can't be handed over
  NEW.file_path  := OLD.file_path;
  NEW.file_name  := OLD.file_name;
  NEW.file_mime  := OLD.file_mime;
  NEW.file_size  := OLD.file_size;
  IF (OLD.kind = 'file') <> (NEW.kind = 'file') THEN NEW.kind := OLD.kind; END IF;
  RETURN NEW;
END;
$$;


-- ════════════════════════════════════════════════════════════════
-- RPC: delete a folder (with everything inside), return the files to remove
-- ════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.delete_material_folder(p_folder uuid)
RETURNS text[]
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_paths text[];
BEGIN
  WITH RECURSIVE tree AS (
    SELECT id FROM public.teach_material_folders WHERE id = p_folder AND teacher_id = auth.uid()
    UNION ALL
    SELECT f.id FROM public.teach_material_folders f JOIN tree t ON f.parent_id = t.id
  )
  SELECT coalesce(array_agg(m.file_path), '{}') INTO v_paths
  FROM public.teach_materials m
  WHERE m.folder_id IN (SELECT id FROM tree) AND m.file_path IS NOT NULL;

  DELETE FROM public.teach_material_folders WHERE id = p_folder AND teacher_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'folder not found'; END IF;
  RETURN v_paths;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.delete_material_folder(uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.delete_material_folder(uuid) TO authenticated;


-- ════════════════════════════════════════════════════════════════
-- STORAGE: teach-materials (PRIVATE, 50 MB, path {teacher_id}/{file})
-- ════════════════════════════════════════════════════════════════

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('teach-materials', 'teach-materials', false, 52428800,
        ARRAY[
          'video/*', 'audio/*', 'image/*',
          'application/pdf', 'text/plain', 'text/csv', 'text/markdown', 'application/rtf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.oasis.opendocument.text',
          'application/vnd.oasis.opendocument.presentation',
          'application/vnd.oasis.opendocument.spreadsheet',
          'application/zip', 'application/x-zip-compressed'
        ])
ON CONFLICT (id) DO UPDATE SET
  public             = EXCLUDED.public,
  file_size_limit    = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- reader: the uploader's own folder, or anyone who can see a material using this file
CREATE OR REPLACE FUNCTION public._teach_material_file_readable(p_name text, p_uid uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT split_part(p_name, '/', 1) = p_uid::text
      OR EXISTS (SELECT 1 FROM public.teach_materials m
                 WHERE m.file_path = p_name AND public.can_see_material(m.id, p_uid));
$$;
REVOKE EXECUTE ON FUNCTION public._teach_material_file_readable(text, uuid) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public._teach_material_file_readable(text, uuid) TO authenticated;

DROP POLICY IF EXISTS "teach-materials read"   ON storage.objects;
DROP POLICY IF EXISTS "teach-materials insert" ON storage.objects;
DROP POLICY IF EXISTS "teach-materials delete" ON storage.objects;

CREATE POLICY "teach-materials read" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'teach-materials' AND public._teach_material_file_readable(name, (SELECT auth.uid()))
  );

CREATE POLICY "teach-materials insert" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'teach-materials' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "teach-materials delete" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'teach-materials' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
