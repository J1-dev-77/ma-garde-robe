// Prépare ce qu'on donne à l'IA pour habiller le mannequin : 4 images de référence au plus, et la consigne qui va avec.
import { PIECES_EN, couleursEn } from './consignes.js'
import { urlPhoto } from './stock.js'

const MAX_IMAGES = 4
const COTE = 511 // Cloudflare refuse les références de 512 px et plus
const QUALITE = 0.92
const DESSUS = ['veste', 'maille', 'piece', 'haut']

export const photoDe = v => v.propre || v.original || v.img || ''

/** Une image par pièce. Au-delà de 4 pièces, les plus visibles gardent la leur et les autres se partagent la dernière. */
export function repartir(tenue) {
  if (tenue.length <= MAX_IMAGES) return tenue.map(v => [v])
  const premiere = cats => cats.map(c => tenue.find(v => v.cat === c)).find(Boolean)
  const seules = [...new Set([premiere(DESSUS), premiere(['bas']), premiere(['chaussures'])])].filter(Boolean)
  return [...seules.map(v => [v]), tenue.filter(v => !seules.includes(v))]
}

function porter(v, tenue) {
  const a = cat => tenue.some(p => p.cat === cat)
  if (['haut', 'piece'].includes(v.cat) && a('maille')) return ', worn under the sweater so only a thin collar edge shows'
  if (['haut', 'piece', 'maille'].includes(v.cat) && a('veste')) return ', worn under the jacket'
  if (v.cat === 'veste') return ', worn open on top'
  return v.cat === 'accessoire' ? ', worn in its usual place' : ''
}

const MAX_DETAIL = 220
/** Première phrase de la description : la suite parle parfois de la photo ou d'une pièce voisine. À défaut, le nom. */
function detail(v) {
  const [phrase] = (v.description ?? '').split(/\.(?:\s|$)/)
  return phrase && !/\bimage\b/i.test(phrase) ? `: ${phrase.slice(0, MAX_DETAIL)}` : ` ("${v.nom}")`
}

/** Couleurs corrigées à la main : l'ancienne description les contredirait. */
export const descriptionApres = (v, couleurs) =>
  ([...couleurs].sort().join() === [...(v.couleurs ?? [])].sort().join() ? v.description ?? '' : '')

export function consigne(tenue) {
  const lignes = repartir(tenue).flatMap((groupe, i) => groupe.map(v =>
    `- the ${couleursEn(v)} ${v.cat === 'chaussures' ? 'pair of shoes' : PIECES_EN[v.cat]} from image ${i}${detail(v)}${porter(v, tenue)}`))
  return `Realistic full-length fashion photo, front view, of a matte white faceless shop-window mannequin standing on a plain light grey studio background.
It wears exactly these ${lignes.length} items and nothing else:
${lignes.join('\n')}
Keep the exact colours, patterns, cut and materials of each reference image. Natural drape, arms along the body. The whole mannequin is visible from head to shoes. Soft neutral studio light.`
}

async function charger(v) {
  const img = new Image()
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = () => ko({ code: 'photo_illisible', nom: v.nom }); img.src = urlPhoto(photoDe(v)) })
  return img
}

/** Dessine un groupe de pièces côte à côte sur fond blanc. */
async function dessiner(groupe) {
  const images = await Promise.all(groupe.map(charger))
  const colonnes = Math.ceil(Math.sqrt(groupe.length))
  const case_ = Math.floor(COTE / colonnes)
  const toile = document.createElement('canvas')
  toile.width = COTE
  toile.height = case_ * Math.ceil(groupe.length / colonnes)
  const d = toile.getContext('2d')
  d.fillStyle = '#fff'
  d.fillRect(0, 0, toile.width, toile.height)
  images.forEach((img, i) => {
    const echelle = Math.min(case_ / img.naturalWidth, case_ / img.naturalHeight)
    const [l, h] = [img.naturalWidth * echelle, img.naturalHeight * echelle]
    d.drawImage(img, (i % colonnes) * case_ + (case_ - l) / 2, Math.floor(i / colonnes) * case_ + (case_ - h) / 2, l, h)
  })
  return new Promise((ok, ko) => toile.toBlob(b => (b ? ok(b) : ko(new Error('conversion impossible'))), 'image/jpeg', QUALITE))
}

export const dessinerReferences = tenue => Promise.all(repartir(tenue).map(dessiner))
