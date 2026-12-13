const LIBRARY_KEY = 'libris.library.v1'
const PROGRESS_KEY = 'libris.progress.v1'
const SETTINGS_KEY = 'libris.reader.v1'
const SITE_KEY = 'libris.site.v1'
const BOOKMARKS_KEY = 'libris.bookmarks.v1'
const MARKS_KEY = 'libris.marks.v1'
const ACCOUNT_KEY = 'libris.account.v1'
const ACCOUNTS_KEY = 'libris.accounts.v1'

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function loadLibrary() {
  const list = read(LIBRARY_KEY, [])
  return Array.isArray(list) ? list : []
}

export function saveLibrary(list) {
  return write(LIBRARY_KEY, list)
}

export function loadProgressMap() {
  const map = read(PROGRESS_KEY, {})
  return map && typeof map === 'object' ? map : {}
}

export function saveProgress(novelId, progress) {
  const map = loadProgressMap()
  map[novelId] = progress
  write(PROGRESS_KEY, map)
}

export function removeProgress(novelId) {
  const map = loadProgressMap()
  delete map[novelId]
  write(PROGRESS_KEY, map)
}

export const DEFAULT_SETTINGS = {
  theme: 'paper',
  fontSize: 19,
  lineHeight: 1.8,
  width: 700,
}

export const DEFAULT_SITE_SETTINGS = {
  theme: 'system',
  accent: 'amber',
  font: 'sans',
  size: 'md',
  density: 'comfortable',
}

export function loadSiteSettings() {
  const saved = read(SITE_KEY, {})
  return { ...DEFAULT_SITE_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) }
}

export function saveSiteSettings(settings) {
  return write(SITE_KEY, settings)
}

export function loadBookmarks() {
  const saved = read(BOOKMARKS_KEY, [])
  return Array.isArray(saved) ? saved : []
}

export function saveBookmarks(ids) {
  return write(BOOKMARKS_KEY, ids)
}

export function loadMarks(novelId) {
  const all = read(MARKS_KEY, {})
  const list = all && typeof all === 'object' ? all[novelId] : null
  return Array.isArray(list) ? list : []
}

export function saveMarks(novelId, marks) {
  const all = read(MARKS_KEY, {})
  const map = all && typeof all === 'object' ? all : {}
  if (marks.length) map[novelId] = marks
  else delete map[novelId]
  return write(MARKS_KEY, map)
}

export function removeMarksFor(novelId) {
  const all = read(MARKS_KEY, {})
  const map = all && typeof all === 'object' ? all : {}
  delete map[novelId]
  write(MARKS_KEY, map)
}

// The signed-in account. Local accounts also keep a salted hash list here.
export function loadAccount() {
  const saved = read(ACCOUNT_KEY, null)
  return saved && typeof saved === 'object' && saved.id ? saved : null
}

export function saveAccount(account) {
  return write(ACCOUNT_KEY, account)
}

export function clearAccount() {
  try {
    localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    // Nothing to clear — the identity simply stays on screen until reload.
  }
}

export function loadAccounts() {
  const saved = read(ACCOUNTS_KEY, [])
  return Array.isArray(saved) ? saved : []
}

export function saveAccounts(accounts) {
  return write(ACCOUNTS_KEY, accounts)
}

export function loadReaderSettings() {
  const saved = read(SETTINGS_KEY, {})
  return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) }
}

export function saveReaderSettings(settings) {
  return write(SETTINGS_KEY, settings)
}
