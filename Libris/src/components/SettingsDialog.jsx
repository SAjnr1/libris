const THEMES = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

const ACCENTS = [
  { id: 'amber', label: 'Amber' },
  { id: 'rose', label: 'Rose' },
  { id: 'teal', label: 'Teal' },
  { id: 'indigo', label: 'Indigo' },
  { id: 'moss', label: 'Moss' },
]

const FONTS = [
  { id: 'sans', label: 'Sans', hint: 'Clean interface, serif titles' },
  { id: 'serif', label: 'Serif', hint: 'Bookish throughout' },
  { id: 'classic', label: 'Classic', hint: 'Old-style print, Palatino' },
  { id: 'humanist', label: 'Humanist', hint: 'Friendly and wide, Trebuchet' },
  { id: 'mono', label: 'Mono', hint: 'Evenly spaced, technical' },
  { id: 'arial', label: 'Arial', hint: 'Common sans-serif' },
  { id: 'times', label: 'Times New Roman', hint: 'Classic serif print' },
  { id: 'calibri', label: 'Calibri', hint: 'Modern sans-serif' },
  { id: 'georgia', label: 'Georgia', hint: 'Readable serif' },
  { id: 'verdana', label: 'Verdana', hint: 'Wide and clear' },
  { id: 'courier', label: 'Courier New', hint: 'Typewriter mono' },
]

const SIZES = [
  { id: 'sm', label: 'Small' },
  { id: 'md', label: 'Default' },
  { id: 'lg', label: 'Large' },
  { id: 'xl', label: 'Extra large' },
]

const DENSITIES = [
  { id: 'comfortable', label: 'Comfortable' },
  { id: 'compact', label: 'Compact' },
]

function Segmented({ options, value, onChange, label }) {
  return (
    <div className="setting-row">
      <span className="setting-label">{label}</span>
      <div className="segmented" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            className={value === option.id ? 'is-active' : ''}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

import { useEffect, useState } from 'react'
import { linkGoogleAccount, listLinkedProviders, usingCloudAuth } from '../lib/auth'

export default function SettingsDialog({ settings, onChange, onClose, onReset, user, onToast }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [googleLinked, setGoogleLinked] = useState(usingCloudAuth ? null : true)

  useEffect(() => {
    let cancelled = false
    if (!usingCloudAuth) return () => { cancelled = true }
    ;(async () => {
      const providers = await listLinkedProviders()
      if (cancelled) return
      if (Array.isArray(providers)) {
        setGoogleLinked(providers.includes('google'))
      } else {
        setGoogleLinked(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  const connectGoogle = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await linkGoogleAccount()
      onToast?.('Google account connected.')
      setGoogleLinked(true)
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2 id="settings-title">Appearance</h2>
            <p className="muted">Make the shelf look the way you like it.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <div className="modal-body settings-body">
          <Segmented
            label="Theme"
            options={THEMES}
            value={settings.theme}
            onChange={(theme) => onChange({ ...settings, theme })}
          />

          <div className="setting-row">
            <span className="setting-label">Accent</span>
            <div className="accent-options">
              {ACCENTS.map((accent) => (
                <button
                  key={accent.id}
                  type="button"
                  className={`accent-swatch accent-${accent.id}${
                    settings.accent === accent.id ? ' is-active' : ''
                  }`}
                  title={accent.label}
                  aria-label={accent.label}
                  aria-pressed={settings.accent === accent.id}
                  onClick={() => onChange({ ...settings, accent: accent.id })}
                />
              ))}
            </div>
          </div>

          <div className="setting-row">
            <span className="setting-label">Typeface</span>
            <div className="choice-list">
              {FONTS.map((font) => (
                <button
                  key={font.id}
                  type="button"
                  className={`choice${settings.font === font.id ? ' is-active' : ''}`}
                  onClick={() => onChange({ ...settings, font: font.id })}
                >
                  <strong>{font.label}</strong>
                  <span className="muted tiny">{font.hint}</span>
                </button>
              ))}
            </div>
          </div>

          <Segmented
            label="Text size"
            options={SIZES}
            value={settings.size}
            onChange={(size) => onChange({ ...settings, size })}
          />

          <Segmented
            label="Shelf spacing"
            options={DENSITIES}
            value={settings.density}
            onChange={(density) => onChange({ ...settings, density })}
          />

          <div className="settings-preview">
            <span className="preview-eyebrow">Preview</span>
            <p className="preview-title">The Long Night</p>
            <p className="muted small">A. Writer · 24 chapters</p>
            <div className="preview-progress">
              <div style={{ width: '62%' }} />
            </div>
          </div>

          {usingCloudAuth && (
            <div className="setting-row setting-row-stack">
              <span className="setting-label">Connected accounts</span>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <div className="auth-actions" style={{ justifyContent: 'flex-start' }}>
                {googleLinked !== true && (
                  <button type="button" className="btn ghost" disabled={busy} onClick={connectGoogle} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    {busy ? 'Connecting…' : 'Connect Google account'}
                  </button>
                )}
                {googleLinked === true && (
                  <p className="muted small">Google account connected.</p>
                )}
              </div>
            </div>
          )}

          <footer className="modal-actions">
            <button type="button" className="btn ghost" onClick={onReset}>
              Restore defaults
            </button>
            <button type="button" className="btn primary" onClick={onClose}>
              Done
            </button>
          </footer>
        </div>
      </div>
    </div>
  )
}
