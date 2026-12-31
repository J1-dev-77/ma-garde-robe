// Une petite valise pour plusieurs jours : peu de pièces, qui vont toutes ensemble. Fonctions pures.
import { proposerTenues } from './moteur.js'

const BONUS_DEJA_PRISE = 5 // remettre les mêmes chaussures ou la même veste plutôt que d'en emporter d'autres
const MALUS_VEILLE = 3 // le bas de la veille laisse sa place à l'autre
const REMISES = ['chaussures', 'veste', 'accessoire']
const SEUIL_PLUIE = 50

/** Combien de pièces emporter au plus, par catégorie. Les hauts, eux, changent chaque jour. */
export const limitesValise = jours => ({
  chaussures: jours > 2 ? 2 : 1, veste: jours > 7 ? 2 : 1, accessoire: 1,
  maille: Math.ceil(jours / 3), bas: Math.min(4, Math.ceil(jours / 2.5)),
})

/** Les pièces encore possibles pour ce jour, vu ce qui est déjà dans la valise. */
function possibles(vetements, prises, limites) {
  const parCat = cat => vetements.filter(v => v.cat === cat && prises.has(v.id))
  const hauts = vetements.filter(v => v.cat === 'haut' && v.dispo !== false)
  const hautsNeufs = hauts.some(v => !prises.has(v.id))
  return vetements.filter(v => {
    if (v.cat === 'haut') return !hautsNeufs || !prises.has(v.id)
    return prises.has(v.id) || parCat(v.cat).length < (limites[v.cat] ?? Infinity)
  })
}

/**
 * @param {{date: string, meteo: object|null}[]} jours
 * @param base occasion, gouts, frilosite, refus, coeurs… comme pour proposerTenues
 * @returns {{tenues: {date, items, meteo}[], pieces: string[]}}
 */
export function preparerValise(vetements, jours, base = {}) {
  const limites = limitesValise(jours.length)
  const pluie = jours.some(j => j.meteo?.pluie >= SEUIL_PLUIE)
  const impermeables = vetements.some(v => v.cat === 'veste' && v.pluie && v.dispo !== false)
  // Une seule veste dans la valise : s'il doit pleuvoir, autant qu'elle protège.
  const choix = vetements.filter(v => !(pluie && impermeables && limites.veste === 1 && v.cat === 'veste' && !v.pluie))
  const tenues = jours.reduce((faites, { date, meteo }) => {
    const prises = new Set(faites.flatMap(t => t.items))
    const veille = new Set(faites.at(-1)?.items ?? [])
    const gouts = new Map(choix.map(v => [v.id, (base.gouts?.get(v.id) ?? 0)
      + (prises.has(v.id) && REMISES.includes(v.cat) ? BONUS_DEJA_PRISE : 0) - (veille.has(v.id) && v.cat === 'bas' ? MALUS_VEILLE : 0)]))
    const [items] = proposerTenues(possibles(choix, prises, limites), { ...base, date, meteo, gouts, historique: [], exclues: [] }, 1)
    return items ? [...faites, { date, items, meteo }] : faites
  }, [])
  return { tenues, pieces: [...new Set(tenues.flatMap(t => t.items))] }
}
