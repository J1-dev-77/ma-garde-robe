// Actions : « je la porte aujourd'hui », lavage, et retours oubliés.
import { ajouterJours, ecartJours, estPortee } from './moteur.js'
import { annoncer, changer, ecrire, etat, stock } from './etat.js'

export const LAVABLES = ['haut', 'maille', 'bas', 'piece']
const HEURE_LAVAGE = 18
const JOURS_LAVAGE = 3
const HEURE_JOURNEE_ENTAMEE = 14
const PORTS_AVANT_BILAN = 5
const JOURS_OUBLI = 30

export const marquerPortee = (date, portee) => ecrire(stock.modifier('tenues', date, { porteeLe: portee ? Date.now() : null, lavageVu: null }))

/** La dernière tenue portée dont on n'a pas encore demandé si quelque chose part au lavage : le soir même, ou les jours suivants. */
export const tenueALaver = ({ tenues, aujourdhui, heure }) => tenues
  .filter(t => estPortee(t) && t.porteeLe && !t.lavageVu && t.date <= aujourdhui && t.date >= ajouterJours(aujourdhui, -JOURS_LAVAGE))
  .filter(t => t.date < aujourdhui || heure >= HEURE_LAVAGE)
  .sort((a, b) => (a.date < b.date ? 1 : -1))[0]

export const laver = id => ecrire(stock.modifier('vetements', id, { dispo: etat.vetements.find(v => v.id === id)?.dispo === false }))
export const lavageFait = date => ecrire(stock.modifier('tenues', date, { lavageVu: true }))

export async function toutPropre() {
  const sales = etat.vetements.filter(v => v.dispo === false)
  const ok = await ecrire(Promise.all(sales.map(v => stock.modifier('vetements', v.id, { dispo: true }))))
  if (!ok) return
  changer({ filtre: '' })
  annoncer(`${sales.length} pièce${sales.length > 1 ? 's' : ''} de retour dans le dressing.`)
}

/** Le matin, on ouvre sur la tenue du jour si elle attend ; sinon sur celle de demain. */
export const jourDeDepart = ({ tenues, aujourdhui, heure }) =>
  (heure < HEURE_JOURNEE_ENTAMEE && tenues.some(t => t.id === aujourdhui && !t.porteeLe) ? 0 : 1)

/** Les pièces qui dorment. Rien tant que le site ne sait pas vraiment ce que tu portes. */
export function piecesOubliees({ vetements, tenues, aujourdhui }) {
  const portees = tenues.filter(t => estPortee(t) && t.date <= aujourdhui)
  if (portees.length < PORTS_AVANT_BILAN) return []
  const recentes = new Set(portees.filter(t => ecartJours(t.date, aujourdhui) <= JOURS_OUBLI).flatMap(t => t.items))
  return vetements.filter(v => v.cat !== 'accessoire' && v.dispo !== false && !recentes.has(v.id))
}

export const oublierRetours = () => ecrire(Promise.all(etat.refus.filter(r => r.raison).map(r => stock.supprimer('refus', r.id))))
