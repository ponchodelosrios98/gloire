import React, { useEffect, useState } from 'react';

/** Paleta de sprites. '.' = transparente */
const PALETTE: Record<string, string> = {
  K: '#16121f', // negro
  B: '#3b63d9', // azul casaca
  D: '#1d3a9c', // azul sombra
  W: '#fdfbf4', // blanco
  R: '#e84a3a', // rojo
  G: '#ffd23f', // dorado
  S: '#f4cba4', // piel
  H: '#4a2f1b', // pelo
  Y: '#8a5a2b', // madera
  L: '#8fd14f', // verde
  E: '#5cab2e', // verde oscuro
  P: '#ff6fae', // rosa
  C: '#4ff2e0', // cian
  O: '#ff9f1c', // naranja
  N: '#2a1d5e', // noche
};

export type Frame = string[];

function check(frames: Frame[]): Frame[] {
  for (const f of frames) {
    const w = f[0]!.length;
    for (const row of f) if (row.length !== w) throw new Error(`Sprite row width mismatch: "${row}"`);
  }
  return frames;
}

const NAP_BODY = [
  '....HHSSSSHH....',
  '....HSSSSSSH....',
  '....SSKSSKSS....',
  '....SSSSSSSS....',
  '.....SSSSSS.....',
  '......SSSS......',
  '....BBWWWWBB....',
  '...GBBWWWWBBG...',
  '..GGBBWWWWBBGG..',
  '..BBBBWBBWBBBB..',
  '..BBBBWBBWBBBB..',
  '..BBBSSBBBBBBB..',
  '..BBBBBBBBBBBB..',
  '..DBBBBBBBBBBD..',
  '...DDBBBBBBDD...',
];
const NAP_HAT = ['......KKKK......', '...KKKKKKKKKK...', '.KKKKKKKKKKKKKK.', 'KKKKKBRWKKKKKKKK', '.KKKKKKKKKKKKKK.'];
const LEGS_TOGETHER = ['....WWWWWWWW....', '....WWW..WWW....', '....KKK..KKK....', '...KKKK..KKKK...'];
const LEGS_APART = ['....WWWWWWWW....', '...WWW....WWW...', '..KKK......KKK..', '.KKKK......KKKK.'];
const BLINK_BODY = NAP_BODY.map((r, i) => (i === 2 ? '....SSSSSSSS....' : r));

export const NAPOLEON = {
  idle: check([
    [...NAP_HAT, ...NAP_BODY, ...LEGS_TOGETHER],
    [...NAP_HAT, ...NAP_BODY, ...LEGS_TOGETHER],
    [...NAP_HAT, ...NAP_BODY, ...LEGS_TOGETHER],
    [...NAP_HAT, ...BLINK_BODY, ...LEGS_TOGETHER],
  ]),
  march: check([
    [...NAP_HAT, ...NAP_BODY, ...LEGS_APART],
    [...NAP_HAT, ...NAP_BODY, ...LEGS_TOGETHER],
  ]),
  cheer: check([
    ['................', '......KKKK....S.', '...KKKKKKKKKK.S.', '.KKKKKKKKKKKKKSK', 'KKKKKBRWKKKKKKKK', ...NAP_BODY.slice(0, 7), '...GBBWWWWBBGS..', '..GGBBWWWWBBGG..', ...NAP_BODY.slice(9), ...LEGS_APART].map((r) => r.padEnd(16, '.').slice(0, 16)),
    [...NAP_HAT, ...NAP_BODY, ...LEGS_TOGETHER],
  ]),
};

/** Casco espacial: cúpula de cristal en vez de bicornio. */
const SPACE_HELMET = ['.....CCCCCC.....', '....CWWWWWWC....', '...CWWWWWWWWC...', '...CW........C..', '...C..........C.'];
const SPACE_BODY = NAP_BODY.map((r, i) => (i < 5 ? r.replace(/H/g, 'W') : r));
export const NAPOLEON_SPACE = {
  idle: check([
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_TOGETHER],
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_TOGETHER],
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_TOGETHER],
    [...SPACE_HELMET, ...BLINK_BODY.map((r, i) => (i < 5 ? r.replace(/H/g, 'W') : r)), ...LEGS_TOGETHER],
  ]),
  march: check([
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_APART],
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_TOGETHER],
  ]),
  cheer: check([
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_APART],
    [...SPACE_HELMET, ...SPACE_BODY, ...LEGS_TOGETHER],
  ]),
};

/** Soldado de guarnición 8x12 (shako + casaca). */
export const SOLDIER: Frame[] = check([
  ['..KKKK..', '..KRKK..', '..SSSS..', '..SKSK..', '..BWWB..', '.BBWWBB.', '.GBWWBG.', '..BBBB..', '..WWWW..', '..W..W..', '..K..K..', '.KK..KK.'],
  ['..KKKK..', '..KRKK..', '..SSSS..', '..SKSK..', '..BWWB..', '.BBWWBB.', '.GBWWBG.', '..BBBB..', '..WWWW..', '..W..W..', '..K..K..', '..KK.KK.'],
]);

/** Barquito de vela 12x10. */
export const BOAT: Frame[] = check([
  ['.....K......', '.....KW.....', '.....KWW....', '.....KWWW...', '.....KWWWW..', '.....K......', '.YYYYYYYYYY.', '..YYYYYYYY..', '...YYYYYY...', '............'],
  ['.....K......', '.....KW.....', '.....KWW....', '.....KWWW...', '.....KWWWW..', '.....K......', '............', '.YYYYYYYYYY.', '..YYYYYYYY..', '...YYYYYY...'],
]);

/** Nave espacial 14x8. */
export const SHIP: Frame[] = check([
  ['.....WW.......', '....WCCW......', '..WWWCCWWW....', 'WWWWWWWWWWWWW.', '.RRWWWWWWWWWWW', 'WWWWWWWWWWWWW.', '..WWW....WWW..', '.O..........O.'],
  ['.....WW.......', '....WCCW......', '..WWWCCWWW....', 'WWWWWWWWWWWWW.', '.OOWWWWWWWWWWW', 'WWWWWWWWWWWWW.', '..WWW....WWW..', '..O........O..'],
]);

export const FLAG: Frame = check([
  ['Y.........', 'YBBBWWWRRR', 'YBBBWWWRRR', 'YBBBWWWRRR', 'YBBBWWWRRR', 'YBBBWWWRRR', 'Y.........', 'Y.........', 'Y.........', 'Y.........'],
])[0]!;
export const FLAG_WAVE: Frame = check([
  ['Y.........', 'YBBBWWWRR.', 'YBBBWWWRRR', 'YBBBWWWRRR', 'YBBBWWWRRR', 'YBBBWWWRR.', 'Y.........', 'Y.........', 'Y.........', 'Y.........'],
])[0]!;

export const FLAME: Frame[] = check([
  ['...R....', '..RR....', '..RRR...', '.RRORR..', '.RROOR..', 'RROGOORR', 'RROGGORR', '.RRGGRR.', '..RRRR..'],
  ['....R...', '...RR...', '..RRR...', '..RORR..', '.RROORR.', '.ROGOOR.', 'RROGGORR', '.RRGGRR.', '..RRRR..'],
]);
export const FLAME_OFF: Frame = ['........', '........', '........', '...NN...', '..NNNN..', '..NNNN..', '.NNNNNN.', '.NNNNNN.', '..NNNN..'];

export const COIN: Frame[] = check([
  ['..GGGG..', '.GGGGGG.', 'GGOOOOGG', 'GGOGGOGG', 'GGOGGOGG', 'GGOOOOGG', '.GGGGGG.', '..GGGG..'],
  ['...GG...', '..GGGG..', '..GOOG..', '..GOOG..', '..GOOG..', '..GOOG..', '..GGGG..', '...GG...'],
]);

export const EAGLE: Frame = check([
  ['G......G', 'GG....GG', 'GGG..GGG', '.GGGGGG.', '..GKKG..', '..GGGG..', '...GG...', '..G..G..'],
])[0]!;

export const SKULL: Frame = check([['..WWWW..', '.WWWWWW.', 'WWKWWKWW', 'WWWWWWWW', '.WWKKWW.', '.WWWWWW.', '..W.W...', '..W.W...']])[0]!;

/** Renderiza un frame como rects SVG. */
export function PixelRects({ frame, size = 4, ox = 0, oy = 0 }: { frame: Frame; size?: number; ox?: number; oy?: number }) {
  const rects: React.ReactElement[] = [];
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x]!;
      if (c === '.') continue;
      rects.push(<rect key={`${x}-${y}`} x={ox + x * size} y={oy + y * size} width={size} height={size} fill={PALETTE[c] ?? '#f0f'} />);
    }
  });
  return <>{rects}</>;
}

export function Sprite({ frame, size = 4, className, style, flip }: { frame: Frame; size?: number; className?: string; style?: React.CSSProperties; flip?: boolean }) {
  const w = frame[0]!.length * size;
  const h = frame.length * size;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={className} style={{ ...style, transform: flip ? 'scaleX(-1)' : undefined, display: 'block' }} aria-hidden>
      <PixelRects frame={frame} size={size} />
    </svg>
  );
}

export function useFrames(frames: Frame[], ms: number): Frame {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    const id = setInterval(() => setI((x) => (x + 1) % frames.length), ms);
    return () => clearInterval(id);
  }, [frames, ms]);
  return frames[i % frames.length]!;
}

export function Napoleon({ mode = 'idle', size = 5, flip, style, className, space }: { mode?: 'idle' | 'march' | 'cheer'; size?: number; flip?: boolean; style?: React.CSSProperties; className?: string; space?: boolean }) {
  const frames = (space ? NAPOLEON_SPACE : NAPOLEON)[mode];
  const frame = useFrames(frames, mode === 'march' ? 160 : mode === 'cheer' ? 260 : 700);
  return <Sprite frame={frame} size={size} flip={flip} style={style} className={className} />;
}

export function Flame({ on, size = 4 }: { on: boolean; size?: number }) {
  const frame = useFrames(FLAME, 220);
  return <Sprite frame={on ? frame : FLAME_OFF} size={size} />;
}

export function Coin({ size = 3 }: { size?: number }) {
  const frame = useFrames(COIN, 300);
  return <Sprite frame={frame} size={size} />;
}

export function Flag({ size = 3, wave = true }: { size?: number; wave?: boolean }) {
  const frame = useFrames(wave ? [FLAG, FLAG_WAVE] : [FLAG], 400);
  return <Sprite frame={frame} size={size} />;
}
