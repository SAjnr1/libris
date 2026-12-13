import { createClient } from '@neon/neon-js'
import { loadAccount } from './storage'

const authUrl = import.meta.env.VITE_NEON_AUTH_URL
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL

// The values copied from .env.example are placeholders, not a real project.
const isPlaceholder = (value = '') =>
  !value ||
  value.includes('your-project') ||
  value.includes('ep-example') ||
  value.includes('neonauth.example') ||
  value.includes('apirest.example')

// null when the env vars are missing, so the app falls back to localStorage.
// allowAnonymous lets signed-out visitors read the public shelf through the
// database's `anonymous` role.
export const neon =
  isPlaceholder(authUrl) || isPlaceholder(dataApiUrl)
    ? null
    : createClient({
        auth: { url: authUrl, allowAnonymous: true },
        dataApi: { url: dataApiUrl },
      })

export const cloudEnabled = Boolean(neon)

// Bookmarks and progress belong to the signed-in account; a stable random id
// keeps a guest's copy apart on this browser.
export function readerId() {
  const account = loadAccount()
  if (account?.id) return account.id

  const KEY = 'libris.readerId.v1'
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID()
    localStorage.setItem(KEY, id)
  }
  return id
}
