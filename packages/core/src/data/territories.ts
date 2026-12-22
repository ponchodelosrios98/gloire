/** Stylized map of Europe (viewBox 0 0 1000 700). Order = historical campaign. */
export type Realm = 'earth' | 'stars';

export interface Territory {
  id: string;
  name: string;
  year: number;
  battle: string;
  /** polígono SVG "x,y x,y …" */
  points: string;
  /** posición de la etiqueta */
  label: [number, number];
  /** mapa en el que vive */
  realm: Realm;
}

export interface World {
  id: string;
  name: string;
  /** índices [from, to] inclusivos dentro de TERRITORIES */
  range: [number, number];
  /** paleta del terreno libre */
  land: string;
  landDark: string;
  realm: Realm;
}

export const WORLDS: readonly World[] = [
  { id: 'italie', name: 'ITALY', range: [0, 4], land: '#8fd14f', landDark: '#4e8a2a', realm: 'earth' },
  { id: 'rhin', name: 'THE RHINE', range: [5, 8], land: '#5fcf9a', landDark: '#2e8a5e', realm: 'earth' },
  { id: 'grande-armee', name: 'GRANDE ARMEE', range: [9, 13], land: '#f0c860', landDark: '#b07f1c', realm: 'earth' },
  { id: 'iberie', name: 'IBERIA & NORTH', range: [14, 20], land: '#f2a35e', landDark: '#b35f1e', realm: 'earth' },
  { id: 'russie', name: 'RUSSIA', range: [21, 23], land: '#eef3ff', landDark: '#8ea4c8', realm: 'earth' },
  { id: 'etoiles', name: 'THE STARS', range: [24, 31], land: '#b57bff', landDark: '#5a2d9c', realm: 'stars' },
];

export function worldOf(index: number): World {
  return WORLDS.find((w) => index >= w.range[0] && index <= w.range[1]) ?? WORLDS[WORLDS.length - 1]!;
}

/** Polígono pixelado aproximando un planeta. */
function planet(cx: number, cy: number, r: number, n = 12): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(`${Math.round(cx + Math.cos(a) * r)},${Math.round(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

export const TERRITORIES: readonly Territory[] = [
  { id: 'corse', name: 'Corse', year: 1769, battle: 'Ajaccio, where it all begins', points: '455,500 478,494 484,540 462,548', label: [430, 575], realm: 'earth' },
  { id: 'provence', name: 'Provence', year: 1793, battle: 'Siege of Toulon', points: '290,370 400,360 430,420 380,460 330,470 320,420', label: [355, 415], realm: 'earth' },
  { id: 'ile-de-france', name: 'Île-de-France', year: 1799, battle: 'Coup of 18 Brumaire', points: '250,250 340,235 390,275 400,360 290,370 235,330', label: [315, 305], realm: 'earth' },
  { id: 'lombardie', name: 'Lombardie', year: 1796, battle: 'Bridge of Lodi', points: '430,420 500,380 540,400 530,450 460,470 440,450', label: [485, 428], realm: 'earth' },
  { id: 'venetie', name: 'Vénétie', year: 1796, battle: 'Arcole and Rivoli', points: '540,400 600,390 610,440 560,470 530,450', label: [572, 430], realm: 'earth' },
  { id: 'rhenanie', name: 'Rhénanie', year: 1797, battle: 'Treaty of Campo Formio', points: '420,160 470,170 480,250 450,320 400,360 390,275 430,230', label: [440, 255], realm: 'earth' },
  { id: 'pays-bas', name: 'Pays-Bas', year: 1795, battle: 'Batavian Republic', points: '340,170 420,160 430,230 390,275 340,235', label: [385, 210], realm: 'earth' },
  { id: 'suisse', name: 'Suisse', year: 1798, battle: 'Act of Mediation', points: '400,360 450,320 500,340 500,380 430,420', label: [455, 365], realm: 'earth' },
  { id: 'baviere', name: 'Bavière', year: 1805, battle: 'Capitulation of Ulm', points: '480,250 560,255 570,320 500,340 450,320', label: [515, 292], realm: 'earth' },
  { id: 'autriche', name: 'Autriche', year: 1805, battle: 'Austerlitz, the Sun rises', points: '500,340 570,320 650,320 670,380 600,390 540,400 500,380', label: [585, 357], realm: 'earth' },
  { id: 'prusse', name: 'Prusse', year: 1806, battle: 'Jena-Auerstedt', points: '540,110 660,100 700,180 680,230 630,260 620,215 545,215 540,165', label: [615, 165], realm: 'earth' },
  { id: 'saxe', name: 'Saxe', year: 1806, battle: 'Confederation of the Rhine', points: '545,215 620,215 630,260 570,320 560,255', label: [588, 255], realm: 'earth' },
  { id: 'pologne', name: 'Pologne', year: 1807, battle: 'Friedland', points: '630,260 680,230 760,230 790,310 740,350 650,320', label: [710, 290], realm: 'earth' },
  { id: 'naples', name: 'Naples', year: 1806, battle: 'Kingdom of Naples', points: '460,470 530,450 560,470 580,520 560,600 520,640 500,600 470,520', label: [520, 540], realm: 'earth' },
  { id: 'castille', name: 'Castille', year: 1808, battle: 'Charge at Somosierra', points: '110,425 230,410 250,470 220,560 120,600 110,520', label: [172, 500], realm: 'earth' },
  { id: 'catalogne', name: 'Catalogne', year: 1809, battle: 'Siege of Girona', points: '230,410 320,420 330,470 290,520 250,470', label: [282, 462], realm: 'earth' },
  { id: 'portugal', name: 'Portugal', year: 1807, battle: 'Junot enters Lisbon', points: '60,430 110,425 120,520 110,600 70,600 55,520', label: [88, 515], realm: 'earth' },
  { id: 'dalmatie', name: 'Dalmatie', year: 1809, battle: 'Illyrian Provinces', points: '600,390 670,380 690,450 650,500 610,440', label: [645, 440], realm: 'earth' },
  { id: 'westphalie', name: 'Westphalie', year: 1807, battle: "Jérôme's kingdom", points: '470,170 540,165 545,215 560,255 480,250', label: [512, 210], realm: 'earth' },
  { id: 'danemark', name: 'Danemark', year: 1807, battle: 'Danish alliance', points: '490,60 540,60 545,110 540,165 480,150 470,100', label: [508, 112], realm: 'earth' },
  { id: 'suede', name: 'Suède', year: 1810, battle: 'Bernadotte, crown prince', points: '560,15 690,15 705,95 660,100 560,60', label: [630, 58], realm: 'earth' },
  { id: 'lituanie', name: 'Lituanie', year: 1812, battle: 'Crossing the Niemen', points: '700,180 790,150 820,230 790,310 760,230 680,230', label: [755, 225], realm: 'earth' },
  { id: 'smolensk', name: 'Smolensk', year: 1812, battle: 'Battle of Smolensk', points: '790,150 880,150 900,250 860,330 790,310 820,230', label: [845, 240], realm: 'earth' },
  { id: 'moscou', name: 'Moscou', year: 1812, battle: 'Borodino, gates of Moscow', points: '880,150 970,160 990,270 940,340 860,330 900,250', label: [925, 250], realm: 'earth' },
  // ---- World 6: Les Étoiles (sci-fi epilogue) ----
  { id: 'lune', name: 'Lune', year: 2069, battle: 'Landing at Mare Imperium', points: planet(150, 520, 54), label: [150, 600], realm: 'stars' },
  { id: 'mars', name: 'Mars', year: 2074, battle: 'Siege of Olympus Mons', points: planet(330, 380, 62), label: [330, 470], realm: 'stars' },
  { id: 'ceres', name: 'Cérès', year: 2081, battle: 'Asteroid belt blockade', points: planet(470, 560, 34), label: [470, 620], realm: 'stars' },
  { id: 'europa', name: 'Europa', year: 2090, battle: 'Under the ice of Jupiter', points: planet(600, 300, 46), label: [600, 372], realm: 'stars' },
  { id: 'titan', name: 'Titan', year: 2104, battle: 'Methane seas of Saturn', points: planet(740, 470, 56), label: [740, 552], realm: 'stars' },
  { id: 'pluton', name: 'Pluton', year: 2121, battle: 'Edge of the Empire', points: planet(880, 220, 30), label: [880, 276], realm: 'stars' },
  { id: 'proxima', name: 'Proxima b', year: 2250, battle: 'First light of another sun', points: planet(560, 120, 40), label: [560, 186], realm: 'stars' },
  { id: 'andromede', name: 'Andromède', year: 3000, battle: 'The last horizon', points: planet(900, 600, 48), label: [900, 672], realm: 'stars' },
];

export const EARTH_COUNT = TERRITORIES.filter((t) => t.realm === 'earth').length;

export function territoryIndex(id: string): number {
  return TERRITORIES.findIndex((t) => t.id === id);
}
