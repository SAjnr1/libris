// Accounts for Libris.
//
// With Neon configured this is Managed Better Auth (email + password). Without
// it, accounts are kept in this browser only, with salted PBKDF2 hashes, so
// the sign-up / log-in flow still works on localhost.
import { neon } from './neon'
import { fetchAuthorMembership, fetchAdminMembership, grantAuthorMembership, registerAsAuthor } from './db'
import {
  clearAccount,
  loadAccount,
  loadAccounts,
  saveAccount,
  saveAccounts,
} from './storage'

const MIN_PASSWORD = 8
const encoder = new TextEncoder()

export const usingCloudAuth = Boolean(neon)
export const usingLocalAuth = !usingCloudAuth

function normaliseEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function friendly(error) {
  const message = String(error?.message || '')
  const code = String(error?.code || '').toLowerCase()

  if (code === 'invalid_credentials' || /invalid.*(credential|password|email)/i.test(message)) {
    return 'That email and password do not match an account.'
  }
  if (code.includes('user_already') || /already exists|already registered/i.test(message)) {
    return 'An account with that email already exists — log in instead.'
  }
  if (code.includes('email_not_verified') || /verify your email|not verified/i.test(message)) {
    return 'Confirm your email address first, then log in.'
  }
  if (code.includes('password') || /password/i.test(message)) {
    return message || `Use at least ${MIN_PASSWORD} characters for your password.`
  }
  if (code.includes('rate') || /too many|after \d+ seconds/i.test(message)) {
    return 'Too many attempts — wait a moment and try again.'
  }
  if (/invalid otp|invalid code|invalid verification/i.test(message) || code.includes('invalid_otp')) {
    return 'That code is not correct. Check it and try again.'
  }
  if (/otp expired|code expired|expired/i.test(message) || code.includes('otp_expired')) {
    return 'That code has expired. Request a new one.'
  }
  if (/too many attempts/i.test(message) || code.includes('too_many_attempts')) {
    return 'Too many attempts — wait a moment and try again.'
  }
  return message || 'Something went wrong. Try again.'
}

function toUser(user) {
  if (!user) return null
  return {
    id: user.id,
    email: user.email || '',
    name: user.name || user.user_metadata?.name || '',
  }
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('This browser cannot create local accounts.')
  }
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120000, hash: 'SHA-256' },
    key,
    256,
  )
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function validate({ name, email, password }, { requireName = false } = {}) {
  if (requireName && !String(name || '').trim()) {
    throw new Error('Add a name for your account.')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normaliseEmail(email))) {
    throw new Error('Enter a valid email address.')
  }
  if (String(password || '').length < MIN_PASSWORD) {
    throw new Error(`Use at least ${MIN_PASSWORD} characters for your password.`)
  }
}

// True when an error means the account exists but its email is not verified yet.
export function isEmailNotVerifiedError(error) {
  const code = String(error?.code || '').toUpperCase()
  if (code === 'EMAIL_NOT_VERIFIED') return true
  const rawCode = String(error?.error?.code || error?.body?.code || '').toUpperCase()
  if (rawCode === 'EMAIL_NOT_VERIFIED') return true
  const lowerCode = String(error?.code || '').toLowerCase()
  if (lowerCode === 'email_not_confirmed' || lowerCode === 'email_not_verified') return true
  const message = String(error?.message || '')
  return /confirm your email address first|email.*not.*verified|verification required|not confirmed/i.test(message)
}

export function displayName(user) {
  if (!user) return ''
  if (user.name) return user.name
  return user.email ? user.email.split('@')[0] : 'Reader'
}

export async function currentUser() {
  if (neon) {
    try {
      const { data } = await neon.auth.getSession()
      const user = toUser(data?.user)
      if (user) saveAccount(user)
      else clearAccount()
      return user
    } catch {
      return loadAccount()
    }
  }
  return loadAccount()
}

// Returns { user, needsConfirmation }. A null user means the project asks for
// an email verification step before the account has a session.
export async function signUp({ name, email, password, author = false }) {
  if (neon) {
    validate({ name, email, password })
    const address = normaliseEmail(email)
    try {
      const { data } = await neon.auth.signUp.email({
        email: address,
        password,
        name: String(name || '').trim() || address.split('@')[0],
      })
      const user = toUser(data?.user)
      if (data?.session) {
        saveAccount(user)
        if (author) {
          try {
            await grantAuthorMembership(user.id)
          } catch {
            // Author status could not be granted (e.g. not yet approved).
            // The account is still created; an administrator can approve it.
          }
        }
      }
      return { user: data?.session ? user : null, needsConfirmation: !data?.session }
    } catch (error) {
      throw new Error(friendly(error))
    }
  }

  validate({ name, email, password }, { requireName: true })
  const address = normaliseEmail(email)
  const accounts = loadAccounts()
  if (accounts.some((account) => account.email === address)) {
    throw new Error('An account with that email already exists — log in instead.')
  }
  const salt = crypto.randomUUID()
  const account = {
    id: crypto.randomUUID(),
    email: address,
    name: String(name).trim(),
    salt,
    hash: await hashPassword(password, salt),
    createdAt: Date.now(),
    author: Boolean(author),
  }
  saveAccounts([...accounts, account])
  const user = { id: account.id, email: account.email, name: account.name }
  saveAccount(user)
  return { user, needsConfirmation: false }
}

export async function signIn({ email, password }) {
  if (neon) {
    validate({ email, password })
    try {
      const { data } = await neon.auth.signIn.email({
        email: normaliseEmail(email),
        password,
      })
      const user = toUser(data?.user)
      if (user) saveAccount(user)
      return user
    } catch (error) {
      const rawCode = String(error?.error?.code || error?.body?.code || error?.code || '').toUpperCase()
      const code = String(error?.code || '').toLowerCase()
      const message = String(error?.message || '')
      const needsVerification =
        rawCode === 'EMAIL_NOT_VERIFIED' ||
        code === 'email_not_confirmed' ||
        code === 'email_not_verified' ||
        /email.*not.*verified|verification required|not confirmed/i.test(message)
      if (needsVerification) {
        const problem = new Error('Confirm your email address first, then log in.')
        problem.code = 'EMAIL_NOT_VERIFIED'
        throw problem
      }
      throw new Error(friendly(error))
    }
  }

  validate({ email, password })
  const address = normaliseEmail(email)
  const account = loadAccounts().find((item) => item.email === address)
  const hash = account ? await hashPassword(password, account.salt) : ''
  if (!account || hash !== account.hash) {
    throw new Error('That email and password do not match an account.')
  }
  const user = { id: account.id, email: account.email, name: account.name }
  saveAccount(user)
  return user
}

export async function signInWithGoogle() {
  if (!neon) {
    throw new Error('Google sign-in needs Neon Auth to be configured.')
  }
  try {
    // This call starts a full-page redirect to Google's consent screen, so
    // there is no signed-in user to read here — the browser leaves before
    // anything meaningful comes back. App.jsx's mount effect (which calls
    // currentUser() -> neon.auth.getSession()) picks up the session once
    // Google redirects back to callbackURL.
    await neon.auth.signIn.social({ provider: 'google', callbackURL: window.location.origin })
  } catch (error) {
    throw new Error(friendly(error))
  }
}

export async function linkGoogleAccount() {
  if (!neon) throw new Error('Google linking needs Neon configured.')
  try {
    await neon.auth.linkSocial({
      provider: 'google',
      callbackURL: window.location.origin,
    })
  } catch (error) {
    throw new Error(friendly(error))
  }
}

// Returns the list of provider ids linked to the signed-in account, or null
// when it could not be determined (so callers can fall back to showing the
// connect action).
export async function listLinkedProviders() {
  if (!neon) return []
  try {
    const result = await neon.auth.listAccounts()
    const accounts = Array.isArray(result) ? result : (result?.data ?? result?.accounts ?? [])
    if (!Array.isArray(accounts)) return null
    return accounts
      .map((account) => String(account?.providerId || account?.provider || ''))
      .filter(Boolean)
  } catch {
    return null
  }
}

export async function verifyEmailCode({ email, code }) {
  if (!neon) {
    throw new Error('Email verification needs Neon Auth to be configured.')
  }
  try {
    const { data, error } = await neon.auth.emailOtp.verifyEmail({
      email: normaliseEmail(email),
      otp: String(code || '').trim(),
    })
    if (error) throw error
    let user = toUser(data?.user)
    if (!user) {
      try {
        const { data: sessionData } = await neon.auth.getSession()
        user = toUser(sessionData?.user)
      } catch {
        // Fall through; the caller handles a null user.
      }
    }
    if (user) saveAccount(user)
    return user
  } catch (error) {
    throw new Error(friendly(error))
  }
}

export async function resendVerificationCode({ email }) {
  if (!neon) {
    throw new Error('Email verification needs Neon Auth to be configured.')
  }
  try {
    const { error } = await neon.auth.emailOtp.sendVerificationOtp({
      email: normaliseEmail(email),
      type: 'email-verification',
    })
    if (error) throw error
  } catch (error) {
    throw new Error(friendly(error))
  }
}

export async function requestPasswordReset({ email }) {
  if (!neon) {
    throw new Error('Password reset needs Neon Auth to be configured.')
  }
  const address = normaliseEmail(email)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    throw new Error('Enter a valid email address.')
  }
  try {
    const { error } = await neon.auth.forgetPassword.emailOtp({ email: address })
    if (error) throw error
  } catch (error) {
    throw new Error(friendly(error))
  }
}

export async function resetPasswordWithCode({ email, code, password }) {
  validate({ email, password })
  if (!neon) {
    throw new Error('Password reset needs Neon Auth to be configured.')
  }
  try {
    const { error } = await neon.auth.emailOtp.resetPassword({
      email: normaliseEmail(email),
      otp: String(code || '').trim(),
      password,
    })
    if (error) throw error
  } catch (error) {
    throw new Error(friendly(error))
  }
}

export async function signOut() {
  if (neon) {
    try {
      await neon.auth.signOut()
    } catch (error) {
      throw new Error(friendly(error))
    }
  }
  clearAccount()
}

// Whether an account is allowed to enter the author studio.
export async function isAuthor(user) {
  if (!user) return false
  if (neon) {
    try {
      return await fetchAuthorMembership(user.id)
    } catch {
      return false
    }
  }
  const account = loadAccounts().find((item) => item.id === user.id)
  return Boolean(account?.author)
}

// Whether an account is allowed to enter the admin area.
export async function isAdmin(user) {
  if (!user) return false
  if (neon) {
    try {
      return await fetchAdminMembership(user.id)
    } catch {
      return false
    }
  }
  const account = loadAccounts().find((item) => item.id === user.id)
  return Boolean(account?.admin)
}

// Register an already signed-in account as an author. Used when email
// verification delayed the insert during sign-up.
export async function registerAuthor(user) {
  if (!user) return false
  if (neon) {
    try {
      return await registerAsAuthor()
    } catch {
      return false
    }
  }
  const accounts = loadAccounts()
  const index = accounts.findIndex((item) => item.id === user.id)
  if (index === -1) return false
  if (accounts[index].author) return true
  accounts[index] = { ...accounts[index], author: true }
  saveAccounts(accounts)
  return true
}