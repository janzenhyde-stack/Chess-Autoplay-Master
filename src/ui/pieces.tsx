import type { PieceStyle } from './types'

// Original piece drawings on a 100 x 100 grid. Each has an outline and a few inner lines.
const FOOT = 'M22 90 Q22 82 30 81 L70 81 Q78 82 78 90 Z'

const SHAPES: Record<string, { body: string; lines: string }> = {
  p: {
    body: `M50 20 A13 13 0 0 1 58.5 43 Q64 44 64 48 Q64 51 58 52 Q59 68 70 77 Q72 79 72 81 L28 81 Q28 79 30 77 Q41 68 42 52 Q36 51 36 48 Q36 44 41.5 43 A13 13 0 0 1 50 20 Z ${FOOT}`,
    lines: 'M42 52 L58 52 M33 76 L67 76',
  },
  r: {
    body: `M28 20 L38 20 L38 27 L45 27 L45 20 L55 20 L55 27 L62 27 L62 20 L72 20 L70 38 L63 43 Q63 62 69 75 L72 81 L28 81 L31 75 Q37 62 37 43 L30 38 Z ${FOOT}`,
    lines: 'M30.500 37 L69.500 37 M37 44 L63 44 M31 75 L69 75',
  },
  n: {
    body: `M36 26 L40 13 L48 21 Q70 24 75 48 Q78 63 71 81 L30 81 Q29 67 41 57 Q49 50 49 44 Q41 51 34 52 L29 59 Q24 61 20 55 Q19 50 23 45 Q28 31 36 26 Z ${FOOT}`,
    lines: 'M57 27 Q69 40 68 60 M40 34 A2.600 2.600 0 1 1 39.900 34 M25 51 L28 52.500',
  },
  b: {
    body: `M50 9 A5 5 0 0 1 53.500 17.500 Q68 29 66 41 Q65 48 59 51 Q65 52 65 55.500 Q65 58.500 58.500 59 Q60 70 70 77 L72 81 L28 81 L30 77 Q40 70 41.500 59 Q35 58.500 35 55.500 Q35 52 41 51 Q35 48 34 41 Q32 29 46.500 17.500 A5 5 0 0 1 50 9 Z ${FOOT}`,
    lines: 'M50 26 L50 42 M43 34 L57 34 M41.500 59 L58.500 59 M33 76 L67 76',
  },
  q: {
    body: `M16 28 A5.500 5.500 0 1 1 22.500 32.500 L34 48 L32.500 27 A5.500 5.500 0 1 1 39.500 26 L50 44 L60.500 26 A5.500 5.500 0 1 1 67.500 27 L66 48 L77.500 32.500 A5.500 5.500 0 1 1 84 28 Q80 48 71 62 Q68 69 71 77 L72 81 L28 81 L29 77 Q32 69 29 62 Q20 48 16 28 Z ${FOOT}`,
    lines: 'M29 62 Q50 55 71 62 M30.500 70 Q50 64 69.500 70',
  },
  k: {
    body: `M46 8 L54 8 L54 15 L61 15 L61 22.500 L54 22.500 L54 31 Q60 32 61 37 Q74 28 82 38 Q88 48 78 58 Q71 65 71 77 L72 81 L28 81 L29 77 Q29 65 22 58 Q12 48 18 38 Q26 28 39 37 Q40 32 46 31 L46 22.500 L39 22.500 L39 15 L46 15 Z ${FOOT}`,
    lines: 'M50 34 Q44 46 50 58 Q56 46 50 34 M27 63 Q50 55 73 63 M29.500 71 Q50 65 70.500 71',
  },
}

type Paint = { fill: string; edge: string; line: string }
const PAINT: Record<PieceStyle, { w: Paint; b: Paint; edgeWidth: number; lineWidth: number }> = {
  royal: {
    w: { fill: 'url(#cam-ivory)', edge: '#4d3a1c', line: '#8a6a34' },
    b: { fill: 'url(#cam-ebony)', edge: '#c39a4a', line: '#c39a4a' },
    edgeWidth: 2.6,
    lineWidth: 2.2,
  },
  flat: {
    w: { fill: '#fffdf7', edge: '#24221f', line: '#24221f' },
    b: { fill: '#2a2927', edge: '#0c0b0a', line: '#f3eee3' },
    edgeWidth: 3.4,
    lineWidth: 2.6,
  },
  etched: {
    w: { fill: '#f1e6cd', edge: '#7a4b1f', line: '#7a4b1f' },
    b: { fill: '#5b2320', edge: '#2c0f0d', line: '#e6bf8a' },
    edgeWidth: 2.4,
    lineWidth: 1.8,
  },
}

/** Drawn once, hidden. Every piece on every board points here. */
export function PieceDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="cam-ivory" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.55" stopColor="#f0dfb9" />
          <stop offset="1" stopColor="#cda866" />
        </linearGradient>
        <linearGradient id="cam-ebony" x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#5d5b61" />
          <stop offset="0.45" stopColor="#2b2a2e" />
          <stop offset="1" stopColor="#121114" />
        </linearGradient>
      </defs>
      {(Object.keys(PAINT) as PieceStyle[]).flatMap((style) =>
        (['w', 'b'] as const).flatMap((color) =>
          Object.entries(SHAPES).map(([type, shape]) => {
            const { edgeWidth, lineWidth, [color]: paint } = PAINT[style]
            return (
              <symbol key={style + color + type} id={`${style}-${color}${type}`} viewBox="0 0 100 100">
                <path d={shape.body} fill={paint.fill} stroke={paint.edge} strokeWidth={edgeWidth} strokeLinejoin="round" />
                <path d={shape.lines} fill="none" stroke={paint.line} strokeWidth={lineWidth} strokeLinecap="round" strokeLinejoin="round" />
              </symbol>
            )
          }),
        ),
      )}
    </svg>
  )
}

export function Piece({ code, style }: { code: string; style: PieceStyle }) {
  return (
    <svg className="piece-art" viewBox="0 0 100 100" aria-hidden="true">
      <use href={`#${style}-${code}`} />
    </svg>
  )
}
