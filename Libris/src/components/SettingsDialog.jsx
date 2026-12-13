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

export default function SettingsDialog({ settings, onChange, onClose, onReset }) {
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
