/** The 26 Marshals of the First Empire. */
export interface Marshal {
  id: string;
  name: string;
  full: string;
  jp: string;
  year: number;
  epithet: string;
  quote: string;
  hue: number;
}

export const MARSHALS: readonly Marshal[] = [
  { id: 'berthier', name: 'Berthier', full: 'Louis-Alexandre Berthier', jp: 'ベルティエ', year: 1804, epithet: 'The brain of the General Staff', quote: 'The order is clear; the execution, flawless.', hue: 210 },
  { id: 'murat', name: 'Murat', full: 'Joachim Murat', jp: 'ミュラ', year: 1804, epithet: 'First horseman of Europe', quote: 'Charge. Always charge.', hue: 345 },
  { id: 'moncey', name: 'Moncey', full: 'Bon-Adrien Jeannot de Moncey', jp: 'モンセー', year: 1804, epithet: 'The honest one', quote: 'Loyalty is not negotiable.', hue: 150 },
  { id: 'jourdan', name: 'Jourdan', full: 'Jean-Baptiste Jourdan', jp: 'ジュールダン', year: 1804, epithet: 'Victor of Fleurus', quote: 'The whole nation, under arms.', hue: 30 },
  { id: 'massena', name: 'Masséna', full: 'André Masséna', jp: 'マッセナ', year: 1804, epithet: "Victory's favorite child", quote: 'Rivoli was not luck.', hue: 0 },
  { id: 'augereau', name: 'Augereau', full: 'Pierre Augereau', jp: 'オージュロー', year: 1804, epithet: 'The brawler of Castiglione', quote: 'I walk into battle like I walk into my own house.', hue: 260 },
  { id: 'bernadotte', name: 'Bernadotte', full: 'Jean-Baptiste Bernadotte', jp: 'ベルナドット', year: 1804, epithet: 'Future king of Sweden', quote: 'Destiny is patient.', hue: 200 },
  { id: 'soult', name: 'Soult', full: 'Jean-de-Dieu Soult', jp: 'スールト', year: 1804, epithet: 'Finest maneuverer in Europe', quote: 'Pratzen will be ours by dawn.', hue: 45 },
  { id: 'brune', name: 'Brune', full: 'Guillaume Brune', jp: 'ブリュヌ', year: 1804, epithet: 'Victor of Bergen', quote: 'The pen and the sword, together.', hue: 180 },
  { id: 'lannes', name: 'Lannes', full: 'Jean Lannes', jp: 'ランヌ', year: 1804, epithet: "The army's Roland", quote: 'A hussar who is not dead by thirty is a coward.', hue: 15 },
  { id: 'mortier', name: 'Mortier', full: 'Édouard Mortier', jp: 'モルティエ', year: 1804, epithet: 'The big mortar', quote: 'Steady. Like a wall.', hue: 120 },
  { id: 'ney', name: 'Ney', full: 'Michel Ney', jp: 'ネイ', year: 1804, epithet: 'Bravest of the brave', quote: 'The last Frenchman out of Russia.', hue: 355 },
  { id: 'davout', name: 'Davout', full: 'Louis-Nicolas Davout', jp: 'ダヴー', year: 1804, epithet: 'The Iron Marshal', quote: 'One against two at Auerstedt. And I won.', hue: 220 },
  { id: 'bessieres', name: 'Bessières', full: 'Jean-Baptiste Bessières', jp: 'ベシエール', year: 1804, epithet: 'Keeper of the Guard', quote: 'The Guard dies, it does not surrender.', hue: 280 },
  { id: 'kellermann', name: 'Kellermann', full: 'François Christophe Kellermann', jp: 'ケレルマン', year: 1804, epithet: 'Hero of Valmy', quote: 'Long live the nation!', hue: 60 },
  { id: 'lefebvre', name: 'Lefebvre', full: 'François Joseph Lefebvre', jp: 'ルフェーブル', year: 1804, epithet: 'The sergeant who became a duke', quote: 'I paid for my duchy with thirty years of war.', hue: 95 },
  { id: 'perignon', name: 'Pérignon', full: 'Catherine-Dominique de Pérignon', jp: 'ペリニョン', year: 1804, epithet: 'The diplomat', quote: 'Borders are won at the table too.', hue: 170 },
  { id: 'serurier', name: 'Sérurier', full: 'Jean-Mathieu-Philibert Sérurier', jp: 'セリュリエ', year: 1804, epithet: 'The Virgin of Italy', quote: 'Discipline is the only military virtue.', hue: 240 },
  { id: 'victor', name: 'Victor', full: 'Claude Victor-Perrin', jp: 'ヴィクトル', year: 1807, epithet: 'Beau-Soleil', quote: 'Friedland was decided by the guns.', hue: 40 },
  { id: 'macdonald', name: 'Macdonald', full: 'Étienne Macdonald', jp: 'マクドナル', year: 1809, epithet: 'The Scot of Wagram', quote: 'The column advances or dies.', hue: 135 },
  { id: 'oudinot', name: 'Oudinot', full: 'Nicolas Oudinot', jp: 'ウディノ', year: 1809, epithet: 'Thirty-four wounds and counting', quote: 'Another scar, another campaign.', hue: 320 },
  { id: 'marmont', name: 'Marmont', full: 'Auguste de Marmont', jp: 'マルモン', year: 1809, epithet: 'Duke of Ragusa', quote: 'Artillery decides; men confirm.', hue: 75 },
  { id: 'suchet', name: 'Suchet', full: 'Louis-Gabriel Suchet', jp: 'スーシェ', year: 1811, epithet: 'The only one who won in Spain', quote: 'Governing well is also winning.', hue: 190 },
  { id: 'gouvion', name: 'Gouvion Saint-Cyr', full: 'Laurent de Gouvion Saint-Cyr', jp: 'グーヴィオン', year: 1812, epithet: 'The Owl', quote: 'Watch. Wait. Strike.', hue: 255 },
  { id: 'poniatowski', name: 'Poniatowski', full: 'Józef Poniatowski', jp: 'ポニャトフスキ', year: 1813, epithet: 'The Polish prince', quote: 'God entrusted me with the honor of Poland.', hue: 300 },
  { id: 'grouchy', name: 'Grouchy', full: 'Emmanuel de Grouchy', jp: 'グルーシー', year: 1815, epithet: 'The last marshal', quote: 'I marched to the sound of the guns… too late.', hue: 20 },
];
