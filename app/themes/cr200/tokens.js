// CR200's design tokens.
//
// Everything Sonora's shared components draw (the alarm editor, the scene
// editor, About Sonora, the theme chooser, the network map, the upgrade
// advisor) lands on the controller's screen, so the tokens are the screen's:
// white and sky-blue type on deep blue, a brighter blue for what is chosen.
export const tokens = {
  font: '"CR200 Sans", "Arimo", "Helvetica Neue", Helvetica, "Liberation Sans", Arial, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',

  bg: '#08345a',
  'bg-raised': '#0a4273',
  surface: '#0a4273',
  'surface-hover': 'rgba(90, 185, 255, 0.25)',
  'surface-active': 'rgba(90, 185, 255, 0.45)',
  glass: '#0a4273',
  border: 'rgba(90, 185, 255, 0.4)',
  'border-strong': 'rgba(90, 185, 255, 0.75)',

  fg: '#ffffff',
  'fg-muted': 'rgba(255, 255, 255, 0.78)',
  'fg-dim': 'rgba(255, 255, 255, 0.6)',
  'fg-faint': 'rgba(255, 255, 255, 0.4)',

  accent: '#5ab9ff',
  'accent-2': '#0a97ff',
  'accent-fg': '#04233d',
  'accent-dim': 'rgba(10, 151, 255, 0.35)',
  focus: '#ffffff',

  good: '#8ef0a2',
  fair: '#f2d27a',
  poor: '#f2a06e',
  critical: '#ff8a8a',
  info: '#5ab9ff',

  radius: '6px',
  'radius-sm': '4px',
  shadow: '0 6px 18px rgba(0, 0, 0, 0.5)',

  'row-selected': 'rgba(90, 185, 255, 0.45)',
  'row-hover': 'rgba(90, 185, 255, 0.2)',
  'row-playing': 'rgba(90, 185, 255, 0.3)',
  'slider-fill': '#5bb6ef',
  'slider-track': '#10202e',
  thumb: '#9fdcff',
}
