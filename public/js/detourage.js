// Retire un fond uni (mur, lit, sol) en partant des bords de la photo. Fonction pure.

const TOLERANCE_FOND = 60 // écart maximal avec la couleur moyenne du fond
const TOLERANCE_VOISIN = 16 // écart maximal entre deux pixels voisins du fond
const PART_BORD_UNI = 0.7 // en dessous, le fond est trop chargé : on garde la photo
const PART_RETIREE = [0.12, 0.95] // en dehors, le résultat est jugé raté
const MARGE = 2

const mediane = valeurs => [...valeurs].sort((a, b) => a - b)[valeurs.length >> 1]

function pixelsDuBord(l, h) {
  const bord = []
  for (let x = 0; x < l; x++) bord.push(x, (h - 1) * l + x)
  for (let y = 1; y < h - 1; y++) bord.push(y * l, y * l + l - 1)
  return bord
}

/**
 * @param {Uint8ClampedArray} source pixels RVBA
 * @returns {{pixels: Uint8ClampedArray, boite: {x:number,y:number,l:number,h:number}} | null}
 */
export function detourer(source, l, h) {
  const bord = pixelsDuBord(l, h)
  const fond = [0, 1, 2].map(c => mediane(bord.map(p => source[p * 4 + c])))
  const ecart = (p, r, v, b) => Math.hypot(source[p * 4] - r, source[p * 4 + 1] - v, source[p * 4 + 2] - b)
  const ressemble = p => ecart(p, ...fond) < TOLERANCE_FOND
  const departs = bord.filter(ressemble)
  if (departs.length / bord.length < PART_BORD_UNI) return null

  // Remplissage de proche en proche depuis les bords.
  const retire = new Uint8Array(l * h)
  const pile = new Int32Array(l * h)
  let taille = 0
  const ajouter = p => { if (!retire[p]) { retire[p] = 1; pile[taille++] = p } }
  departs.forEach(ajouter)
  let total = 0
  while (taille) {
    const p = pile[--taille]
    total += 1
    const x = p % l
    const voisins = [x > 0 ? p - 1 : -1, x < l - 1 ? p + 1 : -1, p - l, p + l]
    for (const q of voisins) {
      if (q < 0 || q >= l * h || retire[q] || !ressemble(q)) continue
      if (ecart(q, source[p * 4], source[p * 4 + 1], source[p * 4 + 2]) < TOLERANCE_VOISIN) ajouter(q)
    }
  }
  const part = total / (l * h)
  if (part < PART_RETIREE[0] || part > PART_RETIREE[1]) return null

  const pixels = new Uint8ClampedArray(source)
  let [x0, y0, x1, y1] = [l, h, 0, 0]
  for (let p = 0; p < l * h; p++) {
    if (retire[p]) { pixels[p * 4 + 3] = 0; continue }
    const x = p % l
    const y = (p - x) / l
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    // Bord adouci : un pixel qui touche le fond devient à moitié transparent.
    if ((x > 0 && retire[p - 1]) || (x < l - 1 && retire[p + 1]) || retire[p - l] || retire[p + l]) pixels[p * 4 + 3] = 128
  }
  const x = Math.max(0, x0 - MARGE)
  const y = Math.max(0, y0 - MARGE)
  return { pixels, boite: { x, y, l: Math.min(l, x1 + MARGE + 1) - x, h: Math.min(h, y1 + MARGE + 1) - y } }
}

// --- Fond blanc (celui qu'on demande à l'IA) ---
const FOND_CLAIR = 200 // en dessous, l'image n'a pas de fond blanc
const POINT_BLANC = 0.965 // les ombres très pâles deviennent blanches, sinon elles laissent un halo
const BLANC = 247 // après correction, un pixel aussi clair relié au bord est du fond

/**
 * Rend le fond vraiment blanc (une teinte grise ou rosée est corrigée partout) puis transparent.
 * Si un vêtement blanc se confond avec le fond, le résultat reste juste : il s'affiche sur du blanc.
 */
export function detourerBlanc(source, l, h) {
  const bord = pixelsDuBord(l, h)
  const fond = [0, 1, 2].map(c => mediane(bord.map(p => source[p * 4 + c])))
  if (Math.min(...fond) < FOND_CLAIR) return null
  const pixels = Uint8ClampedArray.from(source, (valeur, i) => (i % 4 === 3 ? 255 : (valeur * 255) / (fond[i % 4] * POINT_BLANC)))
  const blanc = p => Math.min(pixels[p * 4], pixels[p * 4 + 1], pixels[p * 4 + 2]) >= BLANC

  const retire = new Uint8Array(l * h)
  const pile = new Int32Array(l * h)
  let taille = 0
  const ajouter = p => { if (!retire[p] && blanc(p)) { retire[p] = 1; pile[taille++] = p } }
  bord.forEach(ajouter)
  while (taille) {
    const p = pile[--taille]
    const x = p % l
    if (x > 0) ajouter(p - 1)
    if (x < l - 1) ajouter(p + 1)
    if (p >= l) ajouter(p - l)
    if (p + l < l * h) ajouter(p + l)
  }
  let [x0, y0, x1, y1] = [l, h, -1, -1]
  for (let p = 0; p < l * h; p++) {
    if (retire[p]) { pixels[p * 4 + 3] = 0; continue }
    const x = p % l
    const y = (p - x) / l
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  if (x1 < 0) return null
  const x = Math.max(0, x0 - MARGE)
  const y = Math.max(0, y0 - MARGE)
  return { pixels, boite: { x, y, l: Math.min(l, x1 + MARGE + 1) - x, h: Math.min(h, y1 + MARGE + 1) - y } }
}
