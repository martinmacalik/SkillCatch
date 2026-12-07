import {
  BookOpen,
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Film,
  Image,
  ListChecks,
  Music,
  PlayCircle,
  Presentation,
  type LucideIcon,
} from 'lucide-react'
import { supabase } from './supabaseClient'
import type { BlockType } from './learn-queries'

/*
 * Teach phase 2: the teacher's materials library (migrations 20261129001 + 20261203001).
 * A material = title + kind + Learn-style blocks, OR an uploaded file (kind 'file').
 * Materials sit in Drive-like folders (owner only). Shared with a class or students,
 * or attached to an assignment. Students read it through RLS (can_see_material),
 * and the file through the teach-materials bucket policy (same rule).
 */

export type MaterialKind = 'lesson' | 'video' | 'exercise' | 'file'
/** the kinds you build from blocks ("Create your own") */
export type BlockMaterialKind = Exclude<MaterialKind, 'file'>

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
  /** null = library root */
  folder_id: string | null
  /** kind 'file' only: path in bucket teach-materials + original name / type / size */
  file_path: string | null
  file_name: string | null
  file_mime: string | null
  file_size: number | null
}

export interface MaterialFolder {
  id: string
  parent_id: string | null
  name: string
  created_at: string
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

export const MATERIAL_KINDS: { kind: BlockMaterialKind; label: string; Icon: LucideIcon }[] = [
  { kind: 'lesson', label: 'Lesson', Icon: BookOpen },
  { kind: 'video', label: 'Video', Icon: PlayCircle },
  { kind: 'exercise', label: 'Exercise', Icon: ListChecks },
]
const FILE_KIND = { kind: 'file' as const, label: 'File', Icon: File }
export const kindInfo = (k: MaterialKind) =>
  k === 'file' ? FILE_KIND : MATERIAL_KINDS.find(x => x.kind === k) ?? MATERIAL_KINDS[0]

export const MAX_MATERIAL_BLOCKS = 50
const COLUMNS = 'id, teacher_id, title, kind, skill_node_id, blocks, updated_at, folder_id, file_path, file_name, file_mime, file_size'

// ── files ─────────────────────────────────────────────────────────────────

const BUCKET = 'teach-materials'
export const MATERIAL_FILE_MAX = 50 * 1024 * 1024 // = bucket limit (and Supabase's free-plan cap)
const SIGNED_URL_SECONDS = 60 * 60

/** browsers leave File.type empty for some extensions → fill it in (the bucket checks it) */
const MIME_BY_EXT: Record<string, string> = {
  txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', rtf: 'application/rtf',
  pdf: 'application/pdf',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  odt: 'application/vnd.oasis.opendocument.text', odp: 'application/vnd.oasis.opendocument.presentation',
  ods: 'application/vnd.oasis.opendocument.spreadsheet', zip: 'application/zip',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml',
}
const ALLOWED_MIME = new Set(Object.values(MIME_BY_EXT).concat('application/x-zip-compressed'))

const extOf = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '')

export function fileMime(file: File): string {
  return file.type || MIME_BY_EXT[extOf(file.name)] || ''
}

/** null = OK, otherwise why the file can't be uploaded */
export function fileProblem(file: File): string | null {
  if (file.size > MATERIAL_FILE_MAX) return 'Larger than 50 MB. Upload it to YouTube or Drive and share a link in a lesson.'
  const mime = fileMime(file)
  if (!mime) return 'Unknown file type.'
  if (!/^(video|audio|image)\//.test(mime) && !ALLOWED_MIME.has(mime)) return 'This file type is not supported.'
  return null
}

/** Icon, colour and label for a file, Drive-style (red video, blue doc, yellow slides…). */
export function fileTypeInfo(mime: string | null, name?: string | null): { Icon: LucideIcon; color: string; label: string } {
  const m = mime ?? ''
  const ext = extOf(name ?? '')
  if (m.startsWith('video/')) return { Icon: Film, color: 'text-red-500 bg-red-50', label: 'Video' }
  if (m.startsWith('image/')) return { Icon: Image, color: 'text-rose-500 bg-rose-50', label: 'Image' }
  if (m.startsWith('audio/')) return { Icon: Music, color: 'text-pink-500 bg-pink-50', label: 'Audio' }
  if (m === 'application/pdf') return { Icon: FileText, color: 'text-red-600 bg-red-50', label: 'PDF' }
  if (/presentation|powerpoint/.test(m) || ['ppt', 'pptx', 'odp'].includes(ext))
    return { Icon: Presentation, color: 'text-amber-500 bg-amber-50', label: 'Slides' }
  if (/spreadsheet|excel|csv/.test(m) || ['xls', 'xlsx', 'ods', 'csv'].includes(ext))
    return { Icon: FileSpreadsheet, color: 'text-green-600 bg-green-50', label: 'Sheet' }
  if (/word|opendocument\.text|rtf/.test(m) || ['doc', 'docx', 'odt'].includes(ext))
    return { Icon: FileText, color: 'text-blue-600 bg-blue-50', label: 'Document' }
  if (m.startsWith('text/')) return { Icon: FileText, color: 'text-gray-600 bg-gray-100', label: 'Text' }
  if (/zip/.test(m)) return { Icon: FileArchive, color: 'text-gray-600 bg-gray-100', label: 'Archive' }
  return { Icon: File, color: 'text-gray-600 bg-gray-100', label: 'File' }
}

/** Icon + colour for any material (files by their type, block materials purple). */
export function materialIcon(m: Pick<Material, 'kind' | 'file_mime' | 'file_name'>) {
  if (m.kind === 'file') return fileTypeInfo(m.file_mime, m.file_name)
  const k = kindInfo(m.kind)
  return { Icon: k.Icon, color: 'text-purple-700 bg-purple-50', label: k.label }
}

export function formatBytes(n: number | null | undefined): string {
  if (!n) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} kB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

/** One material per file: uploads into the teacher's folder of the bucket, then adds the row. */
export async function uploadMaterialFile(
  teacherId: string,
  file: File,
  folderId: string | null,
  skillNodeId: string | null,
): Promise<Material> {
  const problem = fileProblem(file)
  if (problem) throw new Error(problem)
  const mime = fileMime(file)
  const ext = extOf(file.name).replace(/[^a-z0-9]/g, '') || 'bin'
  const path = `${teacherId}/${crypto.randomUUID()}.${ext}`
  const { error: up } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false })
  if (up) throw new Error(up.message)

  const name = file.name.slice(0, 200) || `file.${ext}`
  const title = (name.replace(/\.[^.]+$/, '').trim() || name).slice(0, 120)
  const { data, error } = await supabase
    .from('teach_materials')
    .insert({
      teacher_id: teacherId, title, kind: 'file', skill_node_id: skillNodeId, folder_id: folderId,
      file_path: path, file_name: name, file_mime: mime, file_size: file.size,
    })
    .select(COLUMNS)
    .single()
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]) // don't leave the file behind
    fail(error)
  }
  return data as Material
}

/** download = the file name to save as (Content-Disposition: attachment) */
export async function signedMaterialUrl(path: string, download?: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS, download ? { download } : undefined)
  return error ? null : data.signedUrl
}

export async function signedMaterialUrls(paths: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths)]
  const map = new Map<string, string>()
  if (unique.length === 0) return map
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, SIGNED_URL_SECONDS)
  if (error) return map // tiles just show an icon instead of a thumbnail
  for (const item of data ?? []) if (item.path && item.signedUrl) map.set(item.path, item.signedUrl)
  return map
}

// ── folders ───────────────────────────────────────────────────────────────

/** RLS shows only your own folders */
export async function fetchMyFolders(): Promise<MaterialFolder[]> {
  const { data, error } = await supabase
    .from('teach_material_folders')
    .select('id, parent_id, name, created_at')
    .order('name')
  if (error) fail(error)
  return (data ?? []) as MaterialFolder[]
}

export async function createFolder(teacherId: string, name: string, parentId: string | null): Promise<MaterialFolder> {
  const { data, error } = await supabase
    .from('teach_material_folders')
    .insert({ teacher_id: teacherId, name, parent_id: parentId })
    .select('id, parent_id, name, created_at')
    .single()
  if (error) fail(error)
  return data as MaterialFolder
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('teach_material_folders').update({ name }).eq('id', id)
  if (error) fail(error)
}

export async function moveFolder(id: string, parentId: string | null): Promise<void> {
  const { error } = await supabase.from('teach_material_folders').update({ parent_id: parentId }).eq('id', id)
  if (error) fail(error)
}

/** Deletes the folder, its subfolders and every material in them (+ their files). */
export async function deleteFolder(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('delete_material_folder', { p_folder: id })
  if (error) fail(error)
  const paths = (data ?? []) as string[]
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths) // best effort
}

export async function moveMaterial(id: string, folderId: string | null): Promise<void> {
  const { error } = await supabase.from('teach_materials').update({ folder_id: folderId }).eq('id', id)
  if (error) fail(error)
}

/** "Folder › Subfolder" for a folder id (root = '') */
export function folderPath(folders: MaterialFolder[], id: string | null): MaterialFolder[] {
  const byId = new Map(folders.map(f => [f.id, f]))
  const out: MaterialFolder[] = []
  let cur = id ? byId.get(id) : undefined
  while (cur && out.length < 25) {
    out.unshift(cur)
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined
  }
  return out
}

/** the folder itself and everything below it */
export function folderSubtree(folders: MaterialFolder[], id: string): Set<string> {
  const out = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const f of folders) if (f.parent_id && out.has(f.parent_id) && !out.has(f.id)) { out.add(f.id); grew = true }
  }
  return out
}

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

export async function createMaterial(
  teacherId: string,
  title: string,
  kind: BlockMaterialKind,
  skillNodeId: string | null,
  folderId: string | null = null,
): Promise<Material> {
  const { data, error } = await supabase
    .from('teach_materials')
    .insert({ teacher_id: teacherId, title, kind, skill_node_id: skillNodeId, folder_id: folderId })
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

/** filePath: a file material's object, removed after the row (best effort) */
export async function deleteMaterial(id: string, filePath?: string | null): Promise<void> {
  const { error } = await supabase.from('teach_materials').delete().eq('id', id)
  if (error) fail(error)
  if (filePath) await supabase.storage.from(BUCKET).remove([filePath])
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
