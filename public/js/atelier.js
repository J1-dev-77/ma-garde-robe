// L'atelier : chaque photo ajoutée est reconnue, puis refaite proprement par l'IA, sans rien demander.
// Le quota gratuit est quotidien : quand il est atteint, les pièces restantes attendent le lendemain.
import { normaliserVetement } from './moteur.js'
import { etiqueter, messageErreur } from './ia.js'
import { consignePropre, formatPour } from './consignes.js'
import { creerImage } from './serveur.js'
import { detourerPropre, pivoterPhoto, preparerPhoto } from './images.js'
import { estEnPause, heureRecharge, jourQuota, prochaineRecharge } from './quota.js'
import { urlPhoto } from './stock.js'
import { annoncer, changer, etat, stock } from './etat.js'

const EN_PARALLELE = 2
const TAILLE_REFERENCE = 511 // Cloudflare refuse les références de 512 px et plus
const ESSAIS = 2 // une image dont le fond est raté est redemandée une seule fois
const ESSAIS_SURCHARGE = 3 // IA surchargée : on retente tout seul, quelques minutes plus tard
const QUOTAS = ['quota_du_jour', 'limite_du_jour']
const MARGE_RECHARGE = 60 * 1000
const ABANDON = 4 * 60 * 1000 // au-delà, la page qui créait l'image a sans doute été fermée

let enCours = new Set()
let minuteurReprise = 0
const trouver = id => etat.vetements.find(v => v.id === id)
export const aFaire = (vetements, occupes, maintenant) => vetements.filter(v => !occupes.has(v.id)
  && (v.rendu === 'attente' || (v.rendu === 'encours' && maintenant - (v.renduLe ?? 0) > ABANDON)))

/** Délai avant de reprendre une création interrompue par la fermeture de la page, ou null s'il n'y en a pas. */
export function prochaineReprise(vetements, occupes, maintenant) {
  const restes = vetements.filter(v => v.rendu === 'encours' && !occupes.has(v.id))
    .map(v => (v.renduLe ?? 0) + ABANDON - maintenant).filter(reste => reste >= 0)
  return restes.length ? Math.min(...restes) + 1000 : null
}

async function lirePhoto(id) {
  const reponse = await fetch(urlPhoto(id))
  if (!reponse.ok) throw { code: 'photo_absente' }
  return reponse.blob()
}

async function reconnaitre(v, photo) {
  const [fiche] = await etiqueter([photo])
  if (!fiche) throw { code: 'invalid_json' }
  const actuel = trouver(v.id)
  if (!actuel?.aVerifier) return actuel ?? v // fiche corrigée à la main (ou pièce supprimée) pendant la réponse
  await stock.modifier('vetements', v.id, { ...fiche, aVerifier: false })
  return { ...v, ...fiche }
}

/** Une pièce ajoutée avant l'arrivée des descriptions en reçoit une ; le reste de sa fiche ne bouge pas. */
async function completer(v, photo) {
  if (v.description) return v
  const [fiche] = await etiqueter([photo])
  if (!fiche?.description) return v
  await stock.modifier('vetements', v.id, { description: fiche.description })
  return { ...v, description: fiche.description }
}

async function dessiner(v, photo) {
  const { photo: reference } = await preparerPhoto(photo, { fond: false, taille: TAILLE_REFERENCE })
  for (let essai = 0; essai < ESSAIS; essai++) {
    const image = await creerImage(consignePropre(v), [reference], { format: formatPour(v), usage: 'vetement' })
      .catch(erreur => { if (erreur?.code === 'image_refusee' && essai < ESSAIS - 1) return null; throw erreur })
    const propre = image && await detourerPropre(image)
    if (propre) return propre
  }
  throw { code: 'fond_rate' }
}

const enPause = () => estEnPause(etat.pause)

function attendreDemain(id) {
  if (!enPause()) annoncer(`Le quota gratuit du jour est atteint. Il se recharge à ${heureRecharge()} : ouvre le site après, les pièces restantes se feront toutes seules.`)
  changer({ pause: { jour: jourQuota(), tout: (enPause() && etat.pause.tout) || Boolean(trouver(id).aVerifier) } })
  return stock.modifier('vetements', id, { rendu: 'attente' }).catch(() => {})
}

/** Ce qui peut avancer maintenant : quota atteint, on continue seulement à reconnaître les pièces. */
export const possibles = (vetements, { jour, tout }, aujourdhui) =>
  (jour !== aujourdhui ? vetements : tout ? [] : vetements.filter(v => v.aVerifier))

async function traiter(id) {
  let v = trouver(id)
  try {
    await stock.modifier('vetements', id, { rendu: 'encours', renduLe: Date.now(), renduErreur: '' })
    const photo = await lirePhoto(v.original || v.img)
    if (v.aVerifier) v = await reconnaitre(v, photo)
    if (enPause()) return await stock.modifier('vetements', id, { rendu: 'attente' })
    const propre = (await stock.deposerPhoto(await dessiner(await completer(v, photo), photo))).id
    const actuel = trouver(id) // la pièce a pu être supprimée ou refaite entre-temps
    if (!actuel) return await stock.supprimerPhoto(propre)
    try {
      await stock.modifier('vetements', id, { propre, img: propre, rendu: 'fait', renduEssais: 0 })
    } catch (erreur) { await stock.supprimerPhoto(propre).catch(() => {}); throw erreur }
    if (actuel.propre) await stock.supprimerPhoto(actuel.propre).catch(erreur => console.error('photo', actuel.propre, erreur))
    return undefined
  } catch (erreur) {
    console.error('atelier', id, erreur)
    if (!trouver(id)) return undefined
    if (QUOTAS.includes(erreur?.code)) return attendreDemain(id)
    const essais = (trouver(id).renduEssais ?? 0) + 1
    // Laissée « en cours », la pièce est reprise automatiquement après ABANDON.
    if (erreur?.code === 'surcharge' && essais < ESSAIS_SURCHARGE) return stock.modifier('vetements', id, { renduEssais: essais }).catch(() => {})
    annoncer(`« ${trouver(id).nom} » : ${messageErreur(erreur)}`)
    return stock.modifier('vetements', id, { rendu: 'echec', renduEssais: 0, renduErreur: messageErreur(erreur) }).catch(() => {})
  }
}

/** Prend les pièces en attente, quelques-unes à la fois. Appelée à chaque ajout et à l'ouverture du site. */
export function avancer() {
  if (!stock) return
  clearTimeout(minuteurReprise)
  const reprise = prochaineReprise(etat.vetements, enCours, Date.now())
  // Page restée ouverte jusqu'à la recharge du quota : le travail repart tout seul.
  const recharge = enPause() && etat.vetements.some(v => v.rendu === 'attente') ? prochaineRecharge() - Date.now() + MARGE_RECHARGE : null
  const delais = [reprise, recharge].filter(d => d !== null)
  if (delais.length) minuteurReprise = setTimeout(avancer, Math.min(...delais))
  for (const { id } of aFaire(possibles(etat.vetements, etat.pause, jourQuota()), enCours, Date.now()).slice(0, EN_PARALLELE - enCours.size)) {
    enCours = new Set([...enCours, id])
    traiter(id).finally(() => { enCours = new Set([...enCours].filter(x => x !== id)); avancer() })
  }
}

export async function refaire(id) {
  if (!trouver(id) || enCours.has(id)) return
  if (enPause()) annoncer(`Le quota gratuit du jour est atteint. Cette image se fera après ${heureRecharge()}.`)
  await stock.modifier('vetements', id, { rendu: 'attente', renduErreur: '' })
  avancer()
}

/** Tourne d'un quart de tour la photo d'une pièce pas encore refaite : une veste couchée donne une mauvaise image. */
export async function pivoter(id) {
  const v = trouver(id)
  if (!v || enCours.has(id)) return
  enCours = new Set([...enCours, id]) // personne ne la prend pendant ce temps
  try {
    const original = (await stock.deposerPhoto(await pivoterPhoto(await lirePhoto(v.original || v.img)))).id
    try {
      await stock.modifier('vetements', id, { original, decoupe: '', img: v.propre || original })
    } catch (erreur) { await stock.supprimerPhoto(original).catch(() => {}); throw erreur }
    const anciennes = [...new Set([v.original, v.decoupe, v.img])].filter(p => p && p !== v.propre)
    await Promise.allSettled(anciennes.map(p => stock.supprimerPhoto(p)))
  } finally { enCours = new Set([...enCours].filter(x => x !== id)); avancer() }
}

export const pieceNeuve = () => ({ ...normaliserVetement({ nom: 'Nouvelle pièce' }), dispo: true, aVerifier: true, rendu: 'attente' })
