// Colors are stored in the board state by key; the values are Tailwind classes.
export const STICKY_NOTE_COLORS = {
  yellow: 'bg-yellow-200',
  pink: 'bg-pink-200',
  green: 'bg-green-200',
} as const

export const CIRCLE_COLORS = {
  blue: 'bg-sky-200',
  purple: 'bg-violet-200',
  orange: 'bg-orange-200',
} as const

export type StickyNoteColor = keyof typeof STICKY_NOTE_COLORS
export type CircleColor = keyof typeof CIRCLE_COLORS

// Which object types have a color, and which colors they offer. Types without an entry have no color.
export const COLOR_PALETTES: Partial<Record<string, Record<string, string>>> = {
  'sticky-note': STICKY_NOTE_COLORS,
  'circle': CIRCLE_COLORS,
}

export const FONT_SIZES = { S: 14, M: 18, L: 24, XL: 32 } as const

// Everyone else on a board gets a color for their mouse pointer and selection frame.
// It comes from their user id, so a person has the same color on every screen.
const PEER_COLORS = ['#e11d48', '#7c3aed', '#0891b2', '#059669', '#d97706', '#db2777']
export function peerColor(userId: string) {
  const sum = [...userId].reduce((total, char) => total + char.charCodeAt(0), 0)
  return PEER_COLORS[sum % PEER_COLORS.length]!
}
