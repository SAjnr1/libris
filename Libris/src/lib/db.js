// Neon Data API layer. Only imported for its side-effect-free helpers; every
// function throws on a failed request so callers can show one clear message.
import { neon, readerId } from './neon'
import { deleteCoverImage } from './cloudinary'

function rowToNovel(row) {
  return {
    id: row.id,
    title: row.title,
    author: row.author,
    description: row.description,
    text: row.text,
    coverUrl: row.cover_url,
    coverPublicId: row.cover_public_id,
    category: row.category,
    chapterCount: row.chapter_count,
    wordCount: row.word_count,
    createdAt: Date.parse(row.created_at),
    ownerId: row.owner_id,
  }
}

function rowToMark(row) {
  return {
    id: row.id,
    chapter: row.chapter,
    chapterTitle: row.chapter_title,
    fraction: Number(row.fraction),
    note: row.note,
    createdAt: Date.parse(row.created_at),
  }
}

export async function fetchNovels() {
  const { data, error } = await neon
    .from('novels')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data.map(rowToNovel)
}

export async function insertNovel(novel) {
  const { data, error } = await neon
    .from('novels')
    .insert({
      title: novel.title,
      author: novel.author,
      description: novel.description,
      category: novel.category,
      text: novel.text,
      cover_url: novel.coverUrl ?? null,
      cover_public_id: novel.coverPublicId ?? null,
      chapter_count: novel.chapterCount,
      word_count: novel.wordCount,
    })
    .select()
    .single()
  if (error) throw error
  return rowToNovel(data)
}

// Marks, bookmarks and progress are removed by the foreign key cascade.
export async function deleteNovel(id) {
  let coverPublicId = null
  try {
    const { data } = await neon.from('novels').select('cover_public_id').eq('id', id).maybeSingle()
    coverPublicId = data?.cover_public_id || null
  } catch {
    // Ignore lookup failures; deletion of the row still proceeds.
  }
  if (coverPublicId) {
    await deleteCoverImage(coverPublicId)
  }
  const { error } = await neon.from('novels').delete().eq('id', id)
  if (error) throw error
}

// Edit a novel's contents. RLS restricts this to the row's owner.
export async function updateNovel(id, novel) {
  const { data, error } = await neon
    .from('novels')
    .update({
      title: novel.title,
      author: novel.author,
      description: novel.description,
      category: novel.category,
      text: novel.text,
      ...(novel.coverUrl !== undefined ? { cover_url: novel.coverUrl } : {}),
      ...(novel.coverPublicId !== undefined ? { cover_public_id: novel.coverPublicId } : {}),
      chapter_count: novel.chapterCount,
      word_count: novel.wordCount,
    })
    .eq('id', id)
    .select()
    .single()
  if (error) throw error
  return rowToNovel(data)
}

// ★ Starred novels for this reader.
export async function fetchBookmarks() {
  const { data, error } = await neon
    .from('bookmarks')
    .select('novel_id')
    .eq('reader_id', readerId())
  if (error) throw error
  return data.map((row) => row.novel_id)
}

export async function addBookmark(novelId) {
  const { error } = await neon
    .from('bookmarks')
    .upsert(
      { novel_id: novelId, reader_id: readerId() },
      { onConflict: 'novel_id,reader_id', ignoreDuplicates: true },
    )
  if (error) throw error
}

export async function removeBookmark(novelId) {
  const { error } = await neon
    .from('bookmarks')
    .delete()
    .eq('novel_id', novelId)
    .eq('reader_id', readerId())
  if (error) throw error
}

// ⚑ Saved spots inside one novel.
export async function fetchMarks(novelId) {
  const { data, error } = await neon
    .from('marks')
    .select('*')
    .eq('novel_id', novelId)
    .eq('reader_id', readerId())
    .order('chapter', { ascending: true })
    .order('fraction', { ascending: true })
  if (error) throw error
  return data.map(rowToMark)
}

export async function addMark(novelId, mark) {
  const { data, error } = await neon
    .from('marks')
    .insert({
      novel_id: novelId,
      reader_id: readerId(),
      chapter: mark.chapter,
      chapter_title: mark.chapterTitle,
      fraction: mark.fraction,
      note: mark.note,
    })
    .select()
    .single()
  if (error) throw error
  return rowToMark(data)
}

export async function updateMarkNote(markId, note) {
  const { error } = await neon
    .from('marks')
    .update({ note })
    .eq('id', markId)
    .eq('reader_id', readerId())
  if (error) throw error
}

export async function removeMark(markId) {
  const { error } = await neon
    .from('marks')
    .delete()
    .eq('id', markId)
    .eq('reader_id', readerId())
  if (error) throw error
}

// Author allowlist: a Neon Auth user is an author only when listed here.
// Returns true when the given user id exists in public.authors.
export async function fetchPreferences() {
  if (!neon) return null
  const { data, error } = await neon
    .from('preferences')
    .select('site_settings, reader_settings')
    .eq('reader_id', readerId())
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  return { siteSettings: data.site_settings, readerSettings: data.reader_settings }
}

export async function savePreferences(siteSettings, readerSettings) {
  if (!neon) return
  const { error } = await neon
    .from('preferences')
    .upsert(
      {
        reader_id: readerId(),
        site_settings: siteSettings,
        reader_settings: readerSettings,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'reader_id' },
    )
  if (error) throw error
}

export async function grantAuthorMembership(userId) {
  if (!neon) return false
  const id = userId || readerId()
  if (!id) return false
  const { error } = await neon
    .from('authors')
    .upsert({ user_id: id }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (error) throw error
  return true
}

// Self-service author registration: a signed-in user inserts their own id into
// public.authors. A duplicate row is treated as success (already registered).
export async function registerAsAuthor() {
  if (!neon) return false
  const id = readerId()
  if (!id) return false
  try {
    const { error } = await neon.from('authors').insert({ user_id: id })
    if (error) {
      if (isDuplicateAuthorError(error)) return true
      return false
    }
    return true
  } catch (error) {
    if (isDuplicateAuthorError(error)) return true
    return false
  }
}

function isDuplicateAuthorError(error) {
  const code = String(error?.code || '').toLowerCase()
  const message = String(error?.message || '').toLowerCase()
  return code === '23505' || message.includes('duplicate') || message.includes('already exists')
}

export async function fetchAuthorMembership(userId) {
  if (!userId) return false
  const { data, error } = await neon
    .from('authors')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

// Admin allowlist: a Neon Auth user is an admin only when listed here.
// Returns true when the given user id exists in public.admins.
export async function fetchAdminMembership(userId) {
  if (!userId) return false
  const { data, error } = await neon
    .from('admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return Boolean(data)
}

// Reading position: { chapter, fraction }.
export async function saveProgress(novelId, progress) {
  const { error } = await neon.from('progress').upsert(
    {
      novel_id: novelId,
      reader_id: readerId(),
      chapter: progress.chapter,
      fraction: progress.fraction,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'novel_id,reader_id' },
  )
  if (error) throw error
}

export async function fetchProgress() {
  const { data, error } = await neon
    .from('progress')
    .select('novel_id, chapter, fraction')
    .eq('reader_id', readerId())
  if (error) throw error
  const map = {}
  for (const row of data) {
    map[row.novel_id] = { chapter: row.chapter, fraction: Number(row.fraction) }
  }
  return map
}
