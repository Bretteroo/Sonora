// Tenfoot's design tokens.
//
// The color scheme is a Material 3 tonal scheme built in tf.css: every role
// (primary, its container, the surface containers from lowest to highest,
// outline, and the rest) is an OKLCH color whose lightness is fixed by the
// role's tone and whose hue follows --tf-h, the seed. The seed is
// Material's own baseline violet (#6750A4) until the playing artwork offers a
// hue of its own (color.js). Light and dark are the same roles at different
// tones, keyed on the variant.
//
// The tokens below hand those roles to the shared components (the alarm
// editor, About Sonora, the theme chooser), so they wear the scheme too.
// Both variants read the same names; tf.css decides what each resolves to.
export const tokens = {
  font: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  mono: '"Roboto Mono", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace',

  bg: 'var(--tf-surface)',
  'bg-raised': 'var(--tf-surface-container)',
  surface: 'var(--tf-surface-container-low)',
  'surface-hover': 'var(--tf-surface-container-high)',
  'surface-active': 'var(--tf-secondary-container)',
  glass: 'var(--tf-surface-container)',
  border: 'var(--tf-outline-variant)',
  'border-strong': 'var(--tf-outline)',

  fg: 'var(--tf-on-surface)',
  'fg-muted': 'var(--tf-on-surface-variant)',
  'fg-dim': 'var(--tf-on-surface-variant)',
  'fg-faint': 'var(--tf-on-surface-variant)',

  accent: 'var(--tf-primary)',
  'accent-2': 'var(--tf-tertiary)',
  'accent-fg': 'var(--tf-on-primary)',
  'accent-dim': 'var(--tf-primary-container)',
  focus: 'var(--tf-primary)',

  good: 'var(--tf-good)',
  fair: 'var(--tf-fair)',
  poor: 'var(--tf-poor)',
  critical: 'var(--tf-error)',
  info: 'var(--tf-info)',

  radius: '16px',
  'radius-sm': '12px',
  shadow: '0 2px 6px 2px var(--tf-shadow-15), 0 1px 2px var(--tf-shadow-30)',

  // Shared Sonora header and menu colors.
  'header-top': 'var(--tf-surface-container-low)',
  'header-bottom': 'var(--tf-surface-container)',
  'header-rule': 'var(--tf-outline-variant)',
  'menubar-bg': 'var(--tf-surface-container-low)',
  'menubar-fg': 'var(--tf-on-surface)',
  'menu-bg': 'var(--tf-surface-container)',
  'menu-border': 'var(--tf-outline-variant)',
  'menu-hover': 'var(--tf-surface-container-high)',

  // Shared navigation strip.
  'strip-top': 'var(--tf-surface-container-low)',
  'strip-mid': 'var(--tf-surface-container)',
  'strip-bottom': 'var(--tf-surface-container-high)',

  // Shared tiles and selection.
  tile: 'var(--tf-surface-container)',
  'tile-edge': 'var(--tf-surface-container-high)',
  'tile-hover': 'var(--tf-surface-container-high)',
  'tile-hover-edge': 'var(--tf-surface-container-highest)',
  'tile-selected': 'var(--tf-secondary-container)',
  'tile-selected-edge': 'var(--tf-primary)',
  'row-selected-edge': 'var(--tf-primary)',

  // --- generic tokens the shared components read ------------------------
  'row-selected': 'var(--tf-secondary-container)',
  'row-hover': 'var(--tf-hover)',
  'row-playing': 'var(--tf-tertiary-container)',
  'slider-fill': 'var(--tf-primary)',
  'slider-track': 'var(--tf-secondary-container)',
  thumb: 'var(--tf-primary)',
}
