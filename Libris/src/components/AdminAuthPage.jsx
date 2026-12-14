import { useEffect, useRef, useState } from 'react'
import {
  displayName,
  isAdmin,
  isEmailNotVerifiedError,
  requestPasswordReset,
  resendVerificationCode,
  resetPasswordWithCode,
  signIn,
  signOut,
  verifyEmailCode,
} from '../lib/auth'
import { goAuth } from '../lib/routes'
import LibrisMark from './LibrisMark'

function BrandLink() {
  return (
    <a
      className="brand"
      href="#"
      onClick={(event) => {
        event.preventDefault()
        goAuth(null)
      }}
    >
      <LibrisMark />
      <span className="brand-text">
        <strong>Libris</strong>
        <span className="muted tiny">Administrator access</span>
      </span>
    </a>
  )
}

function LoginForm({ onUser, onToast }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [view, setView] = useState('login')
  const [cooldown, setCooldown] = useState(0)
  const [verifyEmail, setVerifyEmail] = useState('')
  const [verifyCode, setVerifyCode] = useState('')
  const [verifyCooldown, setVerifyCooldown] = useState(0)
  const [verifyResendBusy, setVerifyResendBusy] = useState(false)
  const emailRef = useRef(null)
  const verifyCodeRef = useRef(null)

  useEffect(() => {
    emailRef.current?.focus()
  }, [view])

  useEffect(() => {
    if (view === 'verify') verifyCodeRef.current?.focus()
  }, [view])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    if (verifyCooldown <= 0) return
    const timer = setInterval(() => setVerifyCooldown((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [verifyCooldown])

  const submitLogin = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const account = await signIn({ email, password })
      const allowed = await isAdmin(account)
      if (!allowed) {
        try {
          await signOut()
        } catch {
          // Clear the local session anyway.
        }
        setError('This account does not have administrator access.')
        return
      }
      onUser(account)
      onToast(`Logged in as ${displayName(account)}.`)
    } catch (problem) {
      if (isEmailNotVerifiedError(problem)) {
        try {
          await resendVerificationCode({ email })
          setVerifyEmail(email)
          setVerifyCode('')
          setView('verify')
          onToast('Verification code sent. Check your inbox.')
        } catch (resendProblem) {
          setError(resendProblem.message)
        }
        return
      }
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const submitVerify = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const user = await verifyEmailCode({ email: verifyEmail, code: verifyCode })
      if (user) {
        const allowed = await isAdmin(user)
        if (!allowed) {
          try {
            await signOut()
          } catch {
            // Clear the local session anyway.
          }
          setError('This account does not have administrator access.')
          return
        }
        onUser(user)
        onToast(`Logged in as ${displayName(user)}.`)
      } else {
        onToast('Email verified. Please log in as an administrator.')
        setView('login')
        setEmail(verifyEmail)
      }
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const submitResetRequest = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await requestPasswordReset({ email: resetEmail })
      setCode('')
      setNewPassword('')
      setConfirmPassword('')
      setView('reset-code')
      onToast('Reset code sent. Check your inbox.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const submitReset = async (event) => {
    event.preventDefault()
    if (busy) return
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await resetPasswordWithCode({ email: resetEmail, code, password: newPassword })
      onToast('Password updated. Log in with your new password.')
      setView('login')
      setEmail(resetEmail)
      setPassword('')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setBusy(false)
    }
  }

  const handleResendVerify = async () => {
    if (verifyResendBusy || verifyCooldown > 0) return
    setVerifyResendBusy(true)
    setError('')
    try {
      await resendVerificationCode({ email: verifyEmail })
      setVerifyCooldown(30)
      onToast('A new code is on its way.')
    } catch (problem) {
      setError(problem.message)
    } finally {
      setVerifyResendBusy(false)
    }
  }

  if (view === 'verify') {
    return (
      <form className="auth-form" onSubmit={submitVerify}>
        <label className="field">
          <span>Verification code</span>
          <input
            ref={verifyCodeRef}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={verifyCode}
            onChange={(event) => setVerifyCode(event.target.value)}
            placeholder="123456"
            maxLength={8}
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button type="button" className="btn ghost" onClick={() => setView('login')} disabled={busy}>
            Back
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Verifying…' : 'Verify email'}
          </button>
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={handleResendVerify}
          disabled={verifyResendBusy || verifyCooldown > 0}
        >
          {verifyCooldown > 0 ? `Resend in ${verifyCooldown}s` : 'Resend code'}
        </button>
      </form>
    )
  }

  if (view === 'reset-request') {
    return (
      <form className="auth-form" onSubmit={submitResetRequest}>
        <label className="field">
          <span>Email</span>
          <input
            type="email"
            value={resetEmail}
            onChange={(event) => setResetEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button type="button" className="btn ghost" onClick={() => setView('login')} disabled={busy}>
            Back
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset code'}
          </button>
        </div>
      </form>
    )
  }

  if (view === 'reset-code') {
    return (
      <form className="auth-form" onSubmit={submitReset}>
        <label className="field">
          <span>Reset code</span>
          <input
            type="text"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="123456"
          />
        </label>
        <label className="field">
          <span>New password</span>
          <input
            type="password"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="At least 8 characters"
          />
        </label>
        <label className="field">
          <span>Confirm password</span>
          <input
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            placeholder="Repeat password"
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="auth-actions">
          <button type="button" className="btn ghost" onClick={() => setView('reset-request')} disabled={busy}>
            Back
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Updating…' : 'Update password'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <form className="auth-form" onSubmit={submitLogin}>
      <label className="field">
        <span>Email</span>
        <input
          ref={emailRef}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </label>
      <label className="field">
        <span>Password</span>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="At least 8 characters"
          autoComplete="current-password"
        />
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="auth-actions">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
      <button
        type="button"
        className="btn ghost"
        onClick={() => {
          setResetEmail(email)
          setView('reset-request')
        }}
      >
        Forgot password?
      </button>
    </form>
  )
}

function AccountPanel({ user }) {
  return (
    <>
      <div className="account-card">
        <div>
          <strong>{displayName(user)}</strong>
          <p className="muted small">{user.email}</p>
        </div>
      </div>
      <p className="auth-sub">Administrator access to the shared shelf.</p>
      <div className="auth-actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <button type="button" className="btn ghost" onClick={() => goAuth('admin-dashboard')}>
          Admin dashboard
        </button>
        <button type="button" className="btn ghost" onClick={() => goAuth(null)}>
          Back to the library
        </button>
        <button type="button" className="btn primary" onClick={() => goAuth('admin-logout')}>
          Log out
        </button>
      </div>
    </>
  )
}

function LogoutPanel({ user, onUser, onToast }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const logOut = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await signOut()
      onUser(null)
      onToast('You are logged out.')
      goAuth(null)
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <>
      <p className="auth-sub">
        Log out of <strong>{user.email}</strong>? Your session on this device ends.
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="auth-actions">
        <button type="button" className="btn ghost" onClick={() => goAuth('admin')} disabled={busy}>
          Back
        </button>
        <button type="button" className="btn primary" onClick={logOut} disabled={busy}>
          {busy ? 'Signing out…' : 'Log out'}
        </button>
      </div>
    </>
  )
}

export default function AdminAuthPage({ route, user, authReady = true, onUser, onToast }) {
  const [adminStatus, setAdminStatus] = useState(null)

  useEffect(() => {
    let cancelled = false
    if (!authReady) {
      return () => {
        cancelled = true
      }
    }
    if (!user) {
      if (route === 'admin' || route === 'admin-logout' || route === 'admin-dashboard') goAuth('admin-login')
      return () => {
        cancelled = true
      }
    }
    ;(async () => {
      try {
        const allowed = await isAdmin(user)
        if (cancelled) return
        setAdminStatus(allowed)
        if (!allowed) return
        if (route === 'admin-login') goAuth('admin-dashboard')
      } catch {
        if (!cancelled) setAdminStatus(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, route, authReady])

  const checking = !authReady || (Boolean(user) && adminStatus === null)
  const notAdmin = Boolean(user) && adminStatus === false

  return (
    <div className="auth-page admin-auth">
      <header className="auth-top">
        <BrandLink />
        <button type="button" className="auth-back" onClick={() => goAuth(null)}>
          ← Back to the library
        </button>
      </header>

      <main className="auth-main">
        <section className="auth-card" aria-labelledby="auth-title">
          {checking && (
            <>
              <p className="auth-eyebrow">Administrator access</p>
              <h1 id="auth-title">Checking administrator access…</h1>
              <p className="auth-sub">One moment.</p>
            </>
          )}

          {!checking && notAdmin && (
            <>
              <p className="auth-eyebrow">Administrator access</p>
              <h1 id="auth-title">This account does not have administrator access</h1>
              <p className="auth-sub">
                Sign in with an administrator account, or return to the normal site.
              </p>
              <div className="auth-actions">
                <button type="button" className="btn ghost" onClick={() => goAuth(null)}>
                  Back to the library
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={async () => {
                    try {
                      await signOut()
                    } catch {
                      // Clear the local session anyway.
                    }
                    onUser(null)
                    goAuth('admin-login')
                  }}
                >
                  Sign out
                </button>
              </div>
            </>
          )}

          {!checking && !notAdmin && (
            <>
              <div>
                <p className="auth-eyebrow">Administrator access</p>
                <h1 id="auth-title">Sign in to manage the shelf.</h1>
                <p className="auth-sub">Administrator access to the shared shelf.</p>
              </div>

              {!user && route === 'admin-login' && (
                <LoginForm onUser={onUser} onToast={onToast} />
              )}

              {user && route === 'admin' && <AccountPanel user={user} />}
              {user && route === 'admin-logout' && (
                <LogoutPanel user={user} onUser={onUser} onToast={onToast} />
              )}
            </>
          )}
        </section>
      </main>
    </div>
  )
}
