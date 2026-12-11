// CR100's design tokens.
//
// What Sonora's shared components draw (About Sonora, opened from the logo on the case) takes
// its colors from here: the gray of the controller's dialogs, with its dark type and the blue
// of its headings.
export const tokens = {
  font: '"CR100 Sans", "Noto Sans", "Lucida Sans", "Lucida Grande", Verdana, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',

  bg: '#e0e0e0',
  'bg-raised': '#ffffff',
  surface: '#ffffff',
  'surface-hover': 'rgba(14, 76, 146, 0.1)',
  'surface-active': 'rgba(14, 76, 146, 0.2)',
  glass: '#e0e0e0',
  border: '#a0c1db',
  'border-strong': '#63a2d5',

  fg: '#272727',
  'fg-muted': 'rgba(39, 39, 39, 0.8)',
  'fg-dim': 'rgba(39, 39, 39, 0.62)',
  'fg-faint': 'rgba(39, 39, 39, 0.42)',

  accent: '#0e4c92',
  'accent-2': '#1d6db4',
  'accent-fg': '#ffffff',
  'accent-dim': 'rgba(14, 76, 146, 0.25)',
  focus: '#0e4c92',

  good: '#2f7d32',
  fair: '#9a6b00',
  poor: '#b4500c',
  critical: '#c62828',
  info: '#1d6db4',

  radius: '6px',
  'radius-sm': '3px',
  shadow: '0 4px 14px rgba(0, 0, 0, 0.35)',

  // The names most of Sonora's themes set, for the shared components that read them.
  'header-top': '#3f8fd8',
  'header-bottom': '#5ba6e4',
  'header-rule': '#5890b9',
  'strip-top': '#3b99e6',
  'strip-mid': '#2a86d4',
  'strip-bottom': '#1674c0',
  'menubar-bg': '#697585',
  'menubar-fg': '#f0f1f5',
  'menu-bg': '#e0e0e0',
  'menu-border': '#ffffff',
  'menu-hover': '#ffffff',
  tile: '#697584',
  'tile-edge': '#505964',
  'tile-hover': '#768293',
  'tile-hover-edge': '#505964',
  'tile-selected': '#5f6a79',
  'tile-selected-edge': '#ffffff',
  'row-selected-edge': '#94caee',

  'row-selected': '#ffffff',
  'row-hover': 'rgba(255, 255, 255, 0.6)',
  'row-playing': '#bde6f6',
  'slider-fill': '#f1620c',
  'slider-track': '#727272',
  thumb: '#eddc8d',
}

// The same window in a dim room: Sonora's Dark appearance.
export const darkTokens = {
  bg: '#26282b',
  'bg-raised': '#303337',
  surface: '#303337',
  'surface-hover': 'rgba(143, 195, 242, 0.14)',
  'surface-active': 'rgba(143, 195, 242, 0.26)',
  glass: '#26282b',
  border: '#4a5560',
  'border-strong': '#63a2d5',
  fg: '#eceded',
  'fg-muted': 'rgba(236, 237, 237, 0.8)',
  'fg-dim': 'rgba(236, 237, 237, 0.62)',
  'fg-faint': 'rgba(236, 237, 237, 0.42)',
  accent: '#8fc3f2',
  'accent-2': '#5aa8e8',
  'accent-fg': '#10202e',
  'accent-dim': 'rgba(143, 195, 242, 0.28)',
  focus: '#8fc3f2',
  good: '#8ef0a2',
  fair: '#f2d27a',
  poor: '#f2a06e',
  critical: '#ff8a8a',
  info: '#8fc3f2',
  'menu-bg': '#303337',
  'menu-border': '#4a5560',
  'menu-hover': '#3b4046',
  'row-selected': '#3b4046',
  'row-hover': 'rgba(255, 255, 255, 0.08)',
}
