// Actions de l'écran « Essayage » : choisir des pièces et les voir portées par un mannequin.
import { annoncer, changer, ecrire, etat, lecture, stock } from './etat.js'
import { essaiDe, habiller } from './mannequin.js'
import { avecPiece } from './moteur.js'

export { essaiDe }
const trouver = id => etat.vetements.find(v => v.id === id)
const choisir = items => changer({ essayage: { items, confirmer: false } })

export const tenueEssayee = () => ({ items: etat.essayage.items.filter(trouver), titre: 'Ma tenue' })

/** Ajoute une pièce en remplaçant celle qui prend la même place. */
const avec = (items, v) => avecPiece(items.map(trouver).filter(Boolean), v).map(x => x.id)

export function basculerPiece(id) {
  const v = trouver(id)
  const { items } = etat.essayage
  if (v) choisir(items.includes(id) ? items.filter(x => x !== id) : avec(items, v))
}

/** Ouvre une tenue complète et l'habille aussitôt : demander à la voir portée suffit. */
export function essayer(items) {
  choisir(items)
  location.hash = '#essayage'
  if (items.length && !essaiDe(etat.essais, items)) habiller(items)
}

export function essayerPiece(id) {
  const v = trouver(id)
  if (!v) return
  choisir(avec(etat.essayage.items, v))
  location.hash = '#essayage'
}

export function essayerJour() {
  const e = lecture()
  const items = e.tenues.find(t => t.id === e.date)?.items ?? []
  if (!items.length) { annoncer('Pas encore de tenue choisie pour ce jour. Va dans l’écran Tenue.'); return }
  choisir(items)
}

export const vider = () => choisir([])
export const creerPortee = () => habiller(etat.essayage.items.filter(trouver))

/** Premier appui : demande confirmation. Second appui : supprime. */
export async function retirerImage() {
  const essai = essaiDe(etat.essais, etat.essayage.items)
  if (!essai) return
  if (!etat.essayage.confirmer) { changer({ essayage: { ...etat.essayage, confirmer: true } }); return }
  changer({ essayage: { ...etat.essayage, confirmer: false } })
  if (await ecrire(stock.supprimer('essais', essai.id))) await stock.supprimerPhoto(essai.img).catch(erreur => console.error('photo', essai.img, erreur))
}
