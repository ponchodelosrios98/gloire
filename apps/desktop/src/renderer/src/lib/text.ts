/** Uppercase for the pixel font, which lacks accented glyphs: "Île-de-France" -> "ILE-DE-FRANCE". */
export function px(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
}
