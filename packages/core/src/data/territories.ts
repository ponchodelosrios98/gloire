/** Stylized map of Europe (viewBox 0 0 1000 700). Order = historical campaign. */
export interface Territory {
  id: string;
  name: string;
  jp: string;
  year: number;
  battle: string;
  /** polígono SVG "x,y x,y …" */
  points: string;
  /** posición de la etiqueta */
  label: [number, number];
}

export const TERRITORIES: readonly Territory[] = [
  { id: 'corse', name: 'Corse', jp: 'コルシカ', year: 1769, battle: 'Ajaccio, where it all begins', points: '455,500 478,494 484,540 462,548', label: [430, 575] },
  { id: 'provence', name: 'Provence', jp: 'プロヴァンス', year: 1793, battle: 'Siege of Toulon', points: '290,370 400,360 430,420 380,460 330,470 320,420', label: [355, 415] },
  { id: 'ile-de-france', name: 'Île-de-France', jp: 'イル＝ド＝フランス', year: 1799, battle: 'Coup of 18 Brumaire', points: '250,250 340,235 390,275 400,360 290,370 235,330', label: [315, 305] },
  { id: 'lombardie', name: 'Lombardie', jp: 'ロンバルディア', year: 1796, battle: 'Bridge of Lodi', points: '430,420 500,380 540,400 530,450 460,470 440,450', label: [485, 428] },
  { id: 'venetie', name: 'Vénétie', jp: 'ヴェネツィア', year: 1796, battle: 'Arcole and Rivoli', points: '540,400 600,390 610,440 560,470 530,450', label: [572, 430] },
  { id: 'rhenanie', name: 'Rhénanie', jp: 'ライン', year: 1797, battle: 'Treaty of Campo Formio', points: '420,160 470,170 480,250 450,320 400,360 390,275 430,230', label: [440, 255] },
  { id: 'pays-bas', name: 'Pays-Bas', jp: 'ネーデルラント', year: 1795, battle: 'Batavian Republic', points: '340,170 420,160 430,230 390,275 340,235', label: [385, 210] },
  { id: 'suisse', name: 'Suisse', jp: 'スイス', year: 1798, battle: 'Act of Mediation', points: '400,360 450,320 500,340 500,380 430,420', label: [455, 365] },
  { id: 'baviere', name: 'Bavière', jp: 'バイエルン', year: 1805, battle: 'Capitulation of Ulm', points: '480,250 560,255 570,320 500,340 450,320', label: [515, 292] },
  { id: 'autriche', name: 'Autriche', jp: 'オーストリア', year: 1805, battle: 'Austerlitz, the Sun rises', points: '500,340 570,320 650,320 670,380 600,390 540,400 500,380', label: [585, 357] },
  { id: 'prusse', name: 'Prusse', jp: 'プロイセン', year: 1806, battle: 'Jena-Auerstedt', points: '540,110 660,100 700,180 680,230 630,260 620,215 545,215 540,165', label: [615, 165] },
  { id: 'saxe', name: 'Saxe', jp: 'ザクセン', year: 1806, battle: 'Confederation of the Rhine', points: '545,215 620,215 630,260 570,320 560,255', label: [588, 255] },
  { id: 'pologne', name: 'Pologne', jp: 'ポーランド', year: 1807, battle: 'Friedland', points: '630,260 680,230 760,230 790,310 740,350 650,320', label: [710, 290] },
  { id: 'naples', name: 'Naples', jp: 'ナポリ', year: 1806, battle: 'Kingdom of Naples', points: '460,470 530,450 560,470 580,520 560,600 520,640 500,600 470,520', label: [520, 540] },
  { id: 'castille', name: 'Castille', jp: 'カスティーリャ', year: 1808, battle: 'Charge at Somosierra', points: '110,425 230,410 250,470 220,560 120,600 110,520', label: [172, 500] },
  { id: 'catalogne', name: 'Catalogne', jp: 'カタルーニャ', year: 1809, battle: 'Siege of Girona', points: '230,410 320,420 330,470 290,520 250,470', label: [282, 462] },
  { id: 'portugal', name: 'Portugal', jp: 'ポルトガル', year: 1807, battle: 'Junot enters Lisbon', points: '60,430 110,425 120,520 110,600 70,600 55,520', label: [88, 515] },
  { id: 'dalmatie', name: 'Dalmatie', jp: 'ダルマチア', year: 1809, battle: 'Illyrian Provinces', points: '600,390 670,380 690,450 650,500 610,440', label: [645, 440] },
  { id: 'westphalie', name: 'Westphalie', jp: 'ヴェストファーレン', year: 1807, battle: "Jérôme's kingdom", points: '470,170 540,165 545,215 560,255 480,250', label: [512, 210] },
  { id: 'danemark', name: 'Danemark', jp: 'デンマーク', year: 1807, battle: 'Danish alliance', points: '490,60 540,60 545,110 540,165 480,150 470,100', label: [508, 112] },
  { id: 'suede', name: 'Suède', jp: 'スウェーデン', year: 1810, battle: 'Bernadotte, crown prince', points: '560,15 690,15 705,95 660,100 560,60', label: [630, 58] },
  { id: 'lituanie', name: 'Lituanie', jp: 'リトアニア', year: 1812, battle: 'Crossing the Niemen', points: '700,180 790,150 820,230 790,310 760,230 680,230', label: [755, 225] },
  { id: 'smolensk', name: 'Smolensk', jp: 'スモレンスク', year: 1812, battle: 'Battle of Smolensk', points: '790,150 880,150 900,250 860,330 790,310 820,230', label: [845, 240] },
  { id: 'moscou', name: 'Moscou', jp: 'モスクワ', year: 1812, battle: 'Borodino, gates of Moscow', points: '880,150 970,160 990,270 940,340 860,330 900,250', label: [925, 250] },
];

export function territoryIndex(id: string): number {
  return TERRITORIES.findIndex((t) => t.id === id);
}
