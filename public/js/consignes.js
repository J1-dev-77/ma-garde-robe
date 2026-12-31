// Ce qu'on demande à l'IA pour créer la version propre d'un vêtement. Fonctions pures, consignes en anglais (mieux suivies).
const COULEURS_EN = {
  noir: 'black', blanc: 'off-white', gris: 'grey', beige: 'beige', marron: 'brown', marine: 'navy blue', denim: 'denim blue', bleu: 'blue',
  vert: 'green', kaki: 'khaki', jaune: 'yellow', orange: 'orange', rouge: 'red', bordeaux: 'burgundy', rose: 'pink', violet: 'purple',
}
export const PIECES_EN = { haut: 'top', maille: 'sweater', veste: 'jacket', bas: 'trousers', piece: 'one-piece outfit', chaussures: 'shoe', accessoire: 'accessory' }

const VUES = {
  haut: 'Top-down view, unfolded and spread out flat, symmetrical, the left sleeve on the left side and the right sleeve on the right side, both hanging straight down beside the torso, the whole chest and hem in plain view, smooth freshly ironed fabric',
  bas: 'Top-down view, laid out flat and symmetrical, waistband level at the top, both legs straight down, smooth freshly ironed fabric',
  piece: 'Top-down view, laid out flat and symmetrical, shoulders level',
  // Une paire rangée tête-bêche dans sa boîte donnait des chaussures ouvertes aux deux bouts : une seule, de profil.
  chaussures: 'Exactly one single shoe in strict side profile at eye level, outer side facing the camera, sole flat and horizontal at the bottom, one ankle opening at the top above the heel, clean and well kept',
  accessoire: 'Front view, laid out neatly',
}

export const formatPour = v => (['accessoire', 'chaussures'].includes(v.cat) ? '1:1' : '3:4')
export const couleursEn = v => (v.couleurs ?? []).map(c => COULEURS_EN[c] ?? c).join(' and ')

/** N'y nommer que le vêtement : l'IA dessine tout ce qu'on cite, même un corps « invisible » ou ce qu'on dit d'éviter. */
export function consignePropre(v) {
  const couleurs = couleursEn(v)
  return `Online shop packshot of the ${couleurs} ${PIECES_EN[v.cat] ?? 'garment'} from image 0, the only object in the picture.
${v.description ? `Item: ${v.description}\n` : ''}${VUES[v.cat] ?? VUES.haut}.
Faithful copy of image 0: same cut, proportions, length, fabric texture, pattern and visible details, rearranged into this tidy pose.
The exact colour of image 0 as seen in neutral daylight. The item is whole, centred and fills most of the frame.
Plain pure white #FFFFFF background, bright even shadowless light.`
}
