// Préparation des images dans le navigateur : réduction, détourage, conversion.
import { detourer, detourerBlanc } from './detourage.js'

const TAILLE_MAX_PHOTO = 1000
const QUALITE = 0.85
const QUALITE_PROPRE = 0.92

const versBlob = (toile, type, qualite) => new Promise((ok, ko) =>
  toile.toBlob(b => (b ? ok(b) : ko(new Error('conversion impossible'))), type, qualite))

function nouvelleToile(l, h) {
  const toile = document.createElement('canvas')
  toile.width = Math.max(1, Math.round(l))
  toile.height = Math.max(1, Math.round(h))
  return toile
}

/** Dessine le fichier sur une toile, sur fond blanc, réduit si besoin. */
async function ouvrir(fichier, taille) {
  const url = URL.createObjectURL(fichier)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const echelle = Math.min(1, taille / Math.max(img.naturalWidth, img.naturalHeight))
    const toile = nouvelleToile(img.naturalWidth * echelle, img.naturalHeight * echelle)
    const dessin = toile.getContext('2d', { willReadFrequently: true })
    dessin.fillStyle = '#fff'
    dessin.fillRect(0, 0, toile.width, toile.height)
    dessin.drawImage(img, 0, 0, toile.width, toile.height)
    return { toile, dessin }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Garde seulement la partie utile, en WebP transparent. */
async function recadrer({ toile, dessin }, { pixels, boite }, qualite) {
  dessin.putImageData(new ImageData(pixels, toile.width, toile.height), 0, 0)
  const { x, y, l, h } = boite
  const coupe = nouvelleToile(l, h)
  coupe.getContext('2d').drawImage(toile, x, y, l, h, 0, 0, l, h)
  return versBlob(coupe, 'image/webp', qualite)
}

const pixelsDe = ({ toile, dessin }) => dessin.getImageData(0, 0, toile.width, toile.height).data

/** Réduit la photo (ce qui retire aussi ses données de localisation) et tente de retirer le fond. */
export async function preparerPhoto(fichier, { fond = true, taille = TAILLE_MAX_PHOTO } = {}) {
  const image = await ouvrir(fichier, taille)
  const photo = await versBlob(image.toile, 'image/jpeg', QUALITE)
  const resultat = fond && detourer(pixelsDe(image), image.toile.width, image.toile.height)
  return { photo, detouree: resultat ? await recadrer(image, resultat, QUALITE) : null }
}

/** Un quart de tour vers la droite. */
export async function pivoterPhoto(fichier) {
  const { toile } = await ouvrir(fichier, TAILLE_MAX_PHOTO)
  const tournee = nouvelleToile(toile.height, toile.width)
  const dessin = tournee.getContext('2d')
  dessin.translate(tournee.width, 0)
  dessin.rotate(Math.PI / 2)
  dessin.drawImage(toile, 0, 0)
  return versBlob(tournee, 'image/jpeg', QUALITE_PROPRE)
}

/** Nettoie le fond blanc demandé à l'IA. Renvoie null si l'image n'a pas de fond clair. */
export async function detourerPropre(fichier) {
  const image = await ouvrir(fichier, Infinity)
  const resultat = detourerBlanc(pixelsDe(image), image.toile.width, image.toile.height)
  return resultat && recadrer(image, resultat, QUALITE_PROPRE)
}
