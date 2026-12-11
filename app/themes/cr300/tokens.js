// CR300's design tokens.
//
// Everything Sonora's shared components draw (the scene editor, About Sonora, the theme chooser,
// the network map, the upgrade advisor) lands on the controller's screen, so the tokens are the
// screen's: white type on the black of a panel whose unlit pixels give no light at all, and one
// warm color for what is chosen. On the controller itself that color is taken from the cover of
// what is playing (see art color in index.jsx); these are what it is until there is one.
export const tokens = {
  font: '"CR300 Sans", "Roboto Flex", "Helvetica Neue", Helvetica, "Segoe UI", Arial, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',

  bg: '#000000',
  'bg-raised': '#0d0d0f',
  surface: '#131316',
  'surface-hover': 'rgba(255, 255, 255, 0.08)',
  'surface-active': 'rgba(255, 255, 255, 0.16)',
  glass: '#101012',
  border: 'rgba(255, 255, 255, 0.14)',
  'border-strong': 'rgba(255, 255, 255, 0.32)',

  fg: '#ffffff',
  'fg-muted': 'rgba(255, 255, 255, 0.72)',
  'fg-dim': 'rgba(255, 255, 255, 0.5)',
  'fg-faint': 'rgba(255, 255, 255, 0.32)',

  accent: '#ffb86b',
  'accent-2': '#ff9a3d',
  'accent-fg': '#1a0f02',
  'accent-dim': 'rgba(255, 184, 107, 0.28)',
  focus: '#ffffff',

  good: '#7ee0a0',
  fair: '#f2d27a',
  poor: '#f2a06e',
  critical: '#ff7b7b',
  info: '#8fc7ff',

  radius: '14px',
  'radius-sm': '8px',
  shadow: '0 10px 30px rgba(0, 0, 0, 0.7)',

  'row-selected': 'rgba(255, 255, 255, 0.14)',
  'row-hover': 'rgba(255, 255, 255, 0.07)',
  'row-playing': 'rgba(255, 184, 107, 0.2)',
  'slider-fill': '#ffb86b',
  'slider-track': 'rgba(255, 255, 255, 0.16)',
  thumb: '#ffffff',
}
