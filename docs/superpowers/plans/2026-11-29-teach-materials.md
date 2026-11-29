# Teach Phase 2: Materials Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Teachers write materials once from Learn-style blocks, share them with a class or individual students, and attach them to assignments. Students see them in the "Your teacher" card.

**Architecture:**
- `teach_materials` has owner-only RLS writes. It is plain CRUD with no state machine.
- `teach_material_shares` is written only through RPCs, which validate students and send notifications.
- Students read through `can_see_material()`. A material is visible when a share covers them, or when an assignment they can see attaches it.
- The editor reuses `components/learn/editors/BlockEditor` plus dnd-kit sortable. The reader reuses `LearningBlockRenderer`.

**Spec:** `docs/superpowers/specs/2026-11-27-teach-classroom-design.md` §6, and `2026-11-27-learn-block-editor-design.md` (reused editors).

## Global Constraints
- Never commit. Verify with `npx tsc -b` and `npx eslint <files>` in `apps/web`. The user applies the migration.
- Student UI never reveals the class or other students ("your teacher shared…").
- Block shapes must match Learn exactly (`{id, type, content}`, with `content` as in note 22). Max 50 blocks, `pg_column_size(blocks) <= 200000`.
- Material `kind` ∈ `lesson | video | exercise`. It is only a label and icon. The spec's `file` kind is dropped because blocks have no file upload; files stay on assignments.

## Review Focus
1. **The student's link ends** → shared materials disappear for them. The shares stay, and the materials come back if they rejoin, same as assignments.
2. **A material is deleted while attached to an assignment** → the attachment chip shows "Material no longer available". It must not crash.
3. **A teacher shares with a non-active student** → the RPC raises an error.
4. **Unsaved edits in the material editor when it is closed** → the editor saves on blur like Learn. Closing with the text field still focused triggers blur first.
5. **A student opens `?material=<id>` they can't see** → "This material is no longer available".

---

### Task 1: Migration `supabase/migrations/20261129001_teach_materials.sql`
- [ ] `teach_materials(id, teacher_id→profiles, title 1–120, kind check, skill_node_id→skill_nodes null, blocks jsonb array default '[]' check len≤50 and size, created_at, updated_at)`
- [ ] `teach_material_shares(id, material_id→cascade, skill_node_id, student_id null, created_at)`
  - unique index on `(material_id, skill_node_id, coalesce(student_id, '00000000-0000-0000-0000-000000000000'))`
- [ ] Helpers:
  - `can_see_material(p_material, p_uid)`, granted to authenticated. True when:
    - the caller owns the material, or
    - a share for (teacher, skill) exists, the student has `_teach_active_link`, and `student_id` is null or the caller, or
    - an assignment the caller can see (`_teach_student_in_assignment`) has `attachments @> [{"kind":"material","material_id":"<id>"}]`.
- [ ] RLS:
  - materials: SELECT via `can_see_material`; INSERT/UPDATE/DELETE when `teacher_id = auth.uid()`.
  - shares: SELECT for the owner, or for the student it covers.
- [ ] RPCs:
  - `share_material(p_material uuid, p_skill uuid, p_student_ids uuid[]) RETURNS void`
    - owner only, `_teach_licensed` required
    - an empty or null array means the whole class (one row with null `student_id`); otherwise one row per student, each with an active link
    - notifies the newly covered students with `material_shared`
  - `unshare_material(p_share uuid)`: owner only.
  - `material_shares(p_material) RETURNS TABLE(id, skill_node_id, skill_name, student_id, student_name)`: owner only.
  - `my_materials(p_skill) RETURNS TABLE(id, teacher_id, title, kind, shared_at)`: shares that cover the caller.
  - `class_materials(p_skill) RETURNS TABLE(material_id, title, kind, share_id, student_id, student_name, shared_at)`: teacher only.
- [ ] Re-create `_teach_clean_attachments` so that `material` items also keep `title` (≤120).
- [ ] Notifications CHECK: add `material_shared`.

### Task 2: `apps/web/src/lib/teach-materials-queries.ts`
Types:
- `MaterialKind`
- `MaterialBlock {id; type: BlockType; content}`
- `Material {id, teacher_id, title, kind, skill_node_id, blocks, updated_at}`
- `MaterialShare`, `MyMaterialRow`, `ClassMaterialRow`

Functions:
- `fetchMyLibrary(): Promise<Material[]>` (own, ordered by `updated_at` desc)
- `fetchMaterial(id): Promise<Material | null>`
- `createMaterial(title, kind, skillNodeId|null): Promise<Material>`
- `updateMaterial(id, patch: Partial<Pick<Material,'title'|'kind'|'skill_node_id'|'blocks'>>)`
- `deleteMaterial(id)`
- `shareMaterial(id, skillNodeId, studentIds: string[])`
- `unshareMaterial(shareId)`
- `fetchMaterialShares(id)`
- `fetchMyMaterials(skillNodeId)`
- `fetchClassMaterials(skillNodeId)`
- `MATERIAL_KINDS` (label + lucide icon)

The `Attachment` union in `teach-assignments-queries.ts` gains `{kind:'material'; material_id: string; title: string}`.

### Task 3: Teacher UI
- `components/teach/materials/MaterialEditorModal.tsx` (wide Modal):
  - header: title input, kind chips, skill select (from `fetchClassesOverview`)
  - body: sortable `BlockEditor` rows plus the Learn `AddBlockMenu`; blocks save on change (debounce not needed, since the editors save on blur)
  - footer: **Share…**, Delete, Done
- `components/teach/materials/ShareMaterialModal.tsx`:
  - pick a class from `fetchClassesOverview`, then "Whole class" or picked students (`useTeacherStudents`)
  - shows the existing shares with an unshare ×
- `components/teach/materials/MaterialReader.tsx`: renders blocks with `LearningBlockRenderer` (also used by students).
- `MaterialsSection.tsx` → the library: list with kind icon, title, skill tag and updated date; skill filter chips; **New material** creates a material and opens the editor.
- `TeacherDashboard`: render `<MaterialsSection />` again under Classes when `live`.
- `TeachClassPage`: a third tab **Materials** with `class_materials` rows (title, whole class or student name, unshare) and a **Share material** button that picks from the library and then opens `ShareMaterialModal` preset to this class.
- `AssignmentFormModal`: an "Add material" button opens a small library picker and appends `{kind:'material', material_id, title}`.
- `AttachmentList`: a `material` item renders as a chip and opens `MaterialReaderModal` on click (fetch → null → "no longer available").

### Task 4: Student UI
- `YourTeacherCard`: a **Materials** section from `fetchMyMaterials(skill)` filtered by teacher (passed in from `TeachersWidget`, loaded with the other data). A row click sets `?material=<id>`.
- `components/learn/StudentMaterialModal.tsx`, driven by the `material` search param in `TeachersWidget`.
- `NotificationsBell`: `material_shared` → "**{other_name}** shared a material: {title}", linking to `/dashboard/learn/{skill}?material={id}`.

### Task 5: Learning note `docs/learning/23-teach-knihovna-materialu.md`
New concepts only:
- RLS writes for plain CRUD vs RPC for the state machine (note 21)
- jsonb containment `@>` for "attached to an assignment"
- a unique index with `coalesce` for a nullable column
- reusing editors/renderers across features
- the spec status update
