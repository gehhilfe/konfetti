import type { EngineInterface, Register, Timer } from 'claude-code'

type Piece = {
  x: number
  y: number
  vx: number
  vy: number
  gravity: number
  drag: number
  age: number
  life: number
  color: string
  kind: 'confetti' | 'spark'
}
type Cell = { ch: string; color?: string; bg?: string }
type Firework = { atFrame: number; x: number; y: number }

const MAX_ROWS = 60
const FRAME_MS = 40
const BURST_FRAMES = 75
const CONFETTI = ['*', '•', '✦', '▪', '◆', '~', '+', '°', '✧', '♦']
const SPARKS = ['✸', '✦', '*', '+', '·']
const COLORS = ['#ff5f5f', '#ffaf00', '#ffd700', '#5fd75f', '#5fafff', '#af87ff', '#ff87d7', '#00ffff']
const RAINBOW = ['#ff0000', '#ff9900', '#ffff00', '#33ff00', '#0099ff', '#6633ff']

// Small cat for short bands: two frames, the tail and the legs swap.
const SMALL_CAT = [
  [' ,------,  ', ' |  · /\\_/\\', '~|__( ^ .^)', '  ""  ""   '],
  [' ,------,  ', ' | ·  /\\_/\\', '-|__( ^ .^)', '   "" ""   '],
]
const SMALL_CAT_WIDTH = 11
const POPTART = new Set([',', '-', '|', '_'])

// Big cat in pixels, two per cell (half blocks): '.' is see-through.
const PIXEL: Record<string, string> = {
  K: '#000000',
  T: '#ffcc99',
  P: '#ff99ff',
  M: '#ff3399',
  G: '#999999',
  W: '#ffffff',
  R: '#ff9999',
}
const BODY = [
  '.KKKKKKKKKKKKKKKKKKKK.',
  'KTTTTTTTTTTTTTTTTTTTTK',
  'KTTPPPPPPPPPPPPPPPPTTK',
  'KTPPPMPPPPPPPMPPPPPPTK',
  'KTPPPPPPPPPMPPPPPPPPTK',
  'KTPMPPPPPPPPPPPPPMPPTK',
  'KTPPPPPPPPPPPPPPPPPPTK',
  'KTPPPPPMPPPPPPPPPPPPTK',
  'KTPPPPPPPPPPPPMPPPPPTK',
  'KTPPMPPPPPPPPPPPPPPPTK',
  'KTPPPPPPPPPPPPPPPMPPTK',
  'KTTPPPPPPPMPPPPPPPTTTK',
  'KTTTTTTTTTTTTTTTTTTTTK',
  '.KKKKKKKKKKKKKKKKKKKK.',
]
const HEAD = [
  '.KK.......KK..',
  'KGGK.....KGGK.',
  'KGGGKKKKKGGGK.',
  'KGGGGGGGGGGGGK',
  'KGGWKGGGGWKGGK',
  'KGGKKGGKGGKKGK',
  'KRRGGGGGGGGRRK',
  'KRRGKGGKGGKRRK',
  '.KGGKKKKKKKGK.',
  '..KKKKKKKKKK..',
]
const TAILS = [
  ['KK...', 'KGKK.', '.KGGK', '..KKK'],
  ['.....', 'KKKK.', 'KGGGK', '.KKKK'],
]
const LEGS = ['KGGK', '.KK.']
const BIG_CAT_WIDTH = 34
const BIG_CAT_HEIGHT = 16

const fx: {
  pieces: Piece[]
  fireworks: Firework[]
  width: number
  rows: number
  frame: number
  endFrame: number
  catStart: number | undefined
  timer: Timer | undefined
} = {
  pieces: [],
  fireworks: [],
  width: 80,
  rows: 9,
  frame: 0,
  endFrame: 0,
  catStart: undefined,
  timer: undefined,
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!
}

function between(low: number, high: number): number {
  return low + Math.random() * (high - low)
}

function scale(): number {
  return Math.sqrt(fx.rows / 9)
}

function cannon(fromLeft: boolean): void {
  for (let i = 0; i < 14 + fx.rows; i++) {
    const speed = between(0.8, 2.4) * scale()
    fx.pieces.push({
      x: fromLeft ? 0 : fx.width - 1,
      y: fx.rows - 1,
      vx: fromLeft ? speed : -speed,
      vy: -between(0.45, 0.8) * scale(),
      gravity: 0.035,
      drag: 0.985,
      age: 0,
      life: 120,
      color: pick(COLORS),
      kind: 'confetti',
    })
  }
}

function rain(): void {
  const count = Math.max(15, Math.round((fx.width * fx.rows) / 30))
  for (let i = 0; i < count; i++) {
    fx.pieces.push({
      x: Math.random() * fx.width,
      y: -Math.random() * fx.rows * 0.6,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (between(0.6, 1.4) * fx.rows) / 60,
      gravity: 0,
      drag: 0.985,
      age: 0,
      life: 200,
      color: pick(COLORS),
      kind: 'confetti',
    })
  }
}

function explode(firework: Firework): void {
  const color = pick(COLORS)
  const count = 22 + Math.round(fx.rows / 2)
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2
    const speed = between(0.15, 0.3) * scale()
    fx.pieces.push({
      x: firework.x,
      y: firework.y,
      // Terminal cells are about twice as tall as wide.
      vx: Math.cos(angle) * speed * 2,
      vy: Math.sin(angle) * speed,
      gravity: 0.01,
      drag: 0.93,
      age: 0,
      life: between(16, 26),
      color: Math.random() < 0.8 ? color : '#ffffff',
      kind: 'spark',
    })
  }
}

function step(): void {
  fx.frame += 1
  const due = fx.fireworks.filter(f => f.atFrame <= fx.frame)
  fx.fireworks = fx.fireworks.filter(f => f.atFrame > fx.frame)
  due.forEach(explode)

  fx.pieces = fx.pieces
    .map(p => {
      const wobble = p.kind === 'confetti' ? (Math.random() - 0.5) * 0.12 : 0
      const vy = p.kind === 'spark' ? p.vy * p.drag + p.gravity : p.vy + p.gravity
      return { ...p, x: p.x + p.vx, y: p.y + p.vy, vx: p.vx * p.drag + wobble, vy, age: p.age + 1 }
    })
    .filter(p => p.y < fx.rows && p.x >= 0 && p.x < fx.width && p.age < p.life)

  if (fx.catStart !== undefined && fx.frame - fx.catStart > BURST_FRAMES) fx.catStart = undefined
}

function tick($: EngineInterface): void {
  step()
  const isOver = fx.frame >= fx.endFrame && fx.pieces.length === 0 && fx.catStart === undefined
  if (isOver || fx.frame > fx.endFrame + 60) {
    fx.pieces = []
    fx.fireworks = []
    fx.catStart = undefined
    fx.timer?.cancel()
    fx.timer = undefined
  }
  $.ui.invalidate('ui.render')
}

function burst($: EngineInterface): void {
  cannon(true)
  cannon(false)
  rain()
  const fireworks = 4 + Math.floor((fx.width * fx.rows) / 1500)
  for (let i = 0; i < fireworks; i++) {
    fx.fireworks.push({
      atFrame: fx.frame + 6 + Math.floor((i * 50) / fireworks) + Math.floor(Math.random() * 6),
      x: between(fx.width * 0.1, fx.width * 0.9),
      y: between(1, Math.max(2, fx.rows * 0.6)),
    })
  }
  if (fx.catStart === undefined) fx.catStart = fx.frame
  fx.endFrame = fx.frame + BURST_FRAMES
  if (!fx.timer) fx.timer = $.clock.every(FRAME_MS, () => tick($))
}

function paint(grid: Cell[][], row: number, col: number, cell: Cell): void {
  const line = grid[row]
  if (line && col >= 0 && col < line.length) line[col] = cell
}

function plot(pixels: (string | undefined)[][], y: number, x: number, color: string | undefined): void {
  const line = pixels[y]
  if (line && color && x >= 0 && x < line.length) line[x] = color
}

function stamp(pixels: (string | undefined)[][], art: readonly string[], top: number, left: number): void {
  art.forEach((line, r) => {
    ;[...line].forEach((ch, c) => plot(pixels, top + r, left + c, PIXEL[ch]))
  })
}

function drawPieces(grid: Cell[][]): void {
  for (const p of fx.pieces) {
    const glyph =
      p.kind === 'spark'
        ? SPARKS[Math.min(SPARKS.length - 1, Math.floor((p.age / p.life) * SPARKS.length))]!
        : CONFETTI[(Math.floor(p.x * 7 + p.y * 3) + Math.floor(p.age / 4)) % CONFETTI.length]!
    paint(grid, Math.floor(p.y), Math.floor(p.x), { ch: glyph, color: p.color })
  }
}

function catX(width: number, progress: number): number {
  return Math.round(-width + (fx.width + width * 2) * progress)
}

function drawSmallNyan(grid: Cell[][], progress: number): void {
  const x = catX(SMALL_CAT_WIDTH, progress)
  const top = Math.max(0, Math.floor((fx.rows - 4) / 2)) + (Math.floor(fx.frame / 4) % 2)
  const legs = Math.floor(fx.frame / 3) % 2

  // Three rows of half blocks carry six stripes, waving in 4-column steps.
  for (let col = 0; col < x + 1; col++) {
    const wave = (Math.floor((x - col) / 4) + Math.floor(fx.frame / 4)) % 2
    for (let r = 0; r < 3; r++) {
      paint(grid, top + r + wave, col, { ch: '▀', color: RAINBOW[r * 2], bg: RAINBOW[r * 2 + 1] })
    }
  }

  SMALL_CAT[legs]!.forEach((line, r) => {
    const first = line.search(/\S/)
    const last = line.trimEnd().length - 1
    ;[...line].forEach((ch, c) => {
      if (c < first || c > last) return
      const color = ch === '·' ? '#ff005f' : POPTART.has(ch) && c < 8 ? '#ff87d7' : '#e4e4e4'
      paint(grid, top + r, x + c, { ch, color })
    })
  })
}

function drawBigNyan(grid: Cell[][], progress: number): void {
  const pixels: (string | undefined)[][] = Array.from({ length: fx.rows * 2 }, () =>
    Array.from({ length: fx.width }, () => undefined),
  )
  const x = catX(BIG_CAT_WIDTH, progress)
  const bob = Math.floor(fx.frame / 3) % 2
  const top = Math.floor((fx.rows * 2 - BIG_CAT_HEIGHT) / 2) + bob
  const legs = Math.floor(fx.frame / 3) % 2

  // Six stripes of two pixels behind the pop-tart, waving a pixel in 8-column steps.
  for (let col = 0; col < x + 8; col++) {
    const wave = (Math.floor((x - col) / 8) + Math.floor(fx.frame / 3)) % 2
    RAINBOW.forEach((color, i) => {
      plot(pixels, top + 2 + i * 2 + wave - bob, col, color)
      plot(pixels, top + 3 + i * 2 + wave - bob, col, color)
    })
  }

  stamp(pixels, TAILS[legs]!, top + 6 + legs, x)
  for (const leg of [5, 10, 17, 22]) stamp(pixels, LEGS, top + 14, x + leg + legs)
  stamp(pixels, BODY, top, x + 4)
  stamp(pixels, HEAD, top + 4, x + 18 + legs)

  for (let row = 0; row < fx.rows; row++) {
    for (let col = 0; col < fx.width; col++) {
      const upper = pixels[row * 2]![col]
      const lower = pixels[row * 2 + 1]![col]
      if (upper) paint(grid, row, col, { ch: '▀', color: upper, bg: lower })
      else if (lower) paint(grid, row, col, { ch: '▄', color: lower })
    }
  }
}

function drawNyan(grid: Cell[][]): void {
  if (fx.catStart === undefined) return
  const progress = (fx.frame - fx.catStart) / BURST_FRAMES
  if (fx.rows >= 12 && fx.width >= 70) drawBigNyan(grid, progress)
  else drawSmallNyan(grid, progress)
}

export const register: Register = on => {
  on('prompt.submit', ($, e, next) => {
    burst($)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined) burst($)
    return result
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    // Fullscreen hands the band what is left above the prompt; the main screen
    // hands it the terminal's height, so leave room for the prompt and footer.
    const room = e.viewport?.isFullscreen === false ? e.props.maxRows - 8 : e.props.maxRows
    fx.width = Math.max(20, e.props.bodyColumns)
    fx.rows = Math.max(5, Math.min(MAX_ROWS, room))
    const isIdle = fx.pieces.length === 0 && fx.catStart === undefined
    if (e.props.hasSurvey || isIdle) return next(e)

    const grid: Cell[][] = Array.from({ length: fx.rows }, () =>
      Array.from({ length: fx.width }, () => ({ ch: ' ' })),
    )
    drawPieces(grid)
    drawNyan(grid)

    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {grid.map((cells, r) => {
          const spans: Cell[] = []
          for (const cell of cells) {
            const last = spans[spans.length - 1]
            if (last && last.color === cell.color && last.bg === cell.bg) last.ch += cell.ch
            else spans.push({ ...cell })
          }
          return (
            <Text key={`r${r}`} wrap="truncate">
              {spans.map((s, i) =>
                s.color || s.bg ? (
                  <Text key={`s${i}`} color={s.color} backgroundColor={s.bg} bold>
                    {s.ch}
                  </Text>
                ) : (
                  s.ch
                ),
              )}
            </Text>
          )
        })}
      </Box>
    )
  })
}
