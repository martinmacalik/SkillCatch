import { BookOpen, ListChecks, PlayCircle, type LucideIcon } from 'lucide-react'
import { supabase } from './supabaseClient'
import type { BlockType } from './learn-queries'

/*
 * Teach phase 2: the teacher's materials library (migration 20261129001).
 * A material = title + kind + Learn-style blocks; shared with a class or students,
 * or attached to an assignment. Students read it through RLS (can_see_material).
 */

export type MaterialKind = 'lesson' | 'video' | 'exercise'

/** same shape as a Learn block, so the Learn editors and renderers work on it */
export interface MaterialBlock {
  id: string
  type: BlockType
  content: Record<string, unknown>
}

export interface Material {
  id: string
  teacher_id: string
  title: string
  kind: MaterialKind
  skill_node_id: string | null
  blocks: MaterialBlock[]
  updated_at: string
}

export interface MaterialShare {
  id: string
  skill_node_id: string
  skill_name: string
  student_id: string | null // null = whole class
  student_name: string | null
}

export interface MyMaterialRow {
  id: string
  teacher_id: string
  title: string
  kind: MaterialKind
  shared_at: string
}

export interface ClassMaterialRow {
  material_id: string
  title: string
  kind: MaterialKind
  share_id: string
  student_id: string | null
  student_name: string | null
  shared_at: string
}

export const MATERIAL_KINDS: { kind: MaterialKind; label: string; Icon: LucideIcon }[] = [
  { kind: 'lesson', label: 'Lesson', Icon: BookOpen },
  { kind: 'video', label: 'Video', Icon: PlayCircle },
  { kind: 'exercise', label: 'Exercise', Icon: ListChecks },
]
export const kindInfo = (k: MaterialKind) => MATERIAL_KINDS.find(x => x.kind === k) ?? MATERIAL_KINDS[0]

export const MAX_MATERIAL_BLOCKS = 50
const COLUMNS = 'id, teacher_id, title, kind, skill_node_id, blocks, updated_at'

function fail(error: { message?: string } | null): never {
  throw new Error(error?.message || 'Something went wrong.')
}

// ── library (teacher) ─────────────────────────────────────────────────────

export async function fetchMyLibrary(teacherId: string): Promise<Material[]> {
  const { data, error } = await supabase
    .from('teach_materials')
    .select(COLUMNS)
    .eq('teacher_id', teacherId)
    .order('updated_at', { ascending: false })
  if (error) fail(error)
  return (data ?? []) as Material[]
}

/** null = gone, or the caller can't see it */
export async function fetchMaterial(id: string): Promise<Material | null> {
  const { data, error } = await supabase.from('teach_materials').select(COLUMNS).eq('id', id).maybeSingle()
  if (error) fail(error)
  return (data as Material | null) ?? null
}

export async function createMaterial(teacherId: string, title: string, kind: MaterialKind, skillNodeId: string | null): Promise<Material> {
  const { data, error } = await supabase
    .from('teach_materials')
    .insert({ teacher_id: teacherId, title, kind, skill_node_id: skillNodeId })
    .select(COLUMNS)
    .single()
  if (error) fail(error)
  return data as Material
}

export async function updateMaterial(
  id: string,
  patch: Partial<Pick<Material, 'title' | 'kind' | 'skill_node_id' | 'blocks'>>,
): Promise<void> {
  const { error } = await supabase.from('teach_materials').update(patch).eq('id', id)
  if (error) fail(error)
}

export async function deleteMaterial(id: string): Promise<void> {
  const { error } = await supabase.from('teach_materials').delete().eq('id', id)
  if (error) fail(error)
}

// ── sharing ───────────────────────────────────────────────────────────────

/** studentIds empty = the whole class */
export async function shareMaterial(id: string, skillNodeId: string, studentIds: string[]): Promise<void> {
  const { error } = await supabase.rpc('share_material', { p_material: id, p_skill: skillNodeId, p_student_ids: studentIds })
  if (error) fail(error)
}

export async function unshareMaterial(shareId: string): Promise<void> {
  const { error } = await supabase.rpc('unshare_material', { p_share: shareId })
  if (error) fail(error)
}

export async function fetchMaterialShares(id: string): Promise<MaterialShare[]> {
  const { data, error } = await supabase.rpc('material_shares', { p_material: id })
  if (error) fail(error)
  return (data ?? []) as MaterialShare[]
}

export async function fetchClassMaterials(skillNodeId: string): Promise<ClassMaterialRow[]> {
  const { data, error } = await supabase.rpc('class_materials', { p_skill: skillNodeId })
  if (error) fail(error)
  return (data ?? []) as ClassMaterialRow[]
}

// ── student ───────────────────────────────────────────────────────────────

export async function fetchMyMaterials(skillNodeId: string): Promise<MyMaterialRow[]> {
  const { data, error } = await supabase.rpc('my_materials', { p_skill: skillNodeId })
  if (error) fail(error)
  return (data ?? []) as MyMaterialRow[]
}
