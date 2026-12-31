// Tenues composées sans l'IA, et ce que tes choix passés apprennent au site. Fonctions pures : la page et le serveur les partagent.
import { lireEnvies } from './envies.js'
import { ajouterJours, ecartJours, estPortee, expliquer, lireDate, manques, nommerTenue, proposerTenues, signature } from './moteur.js'

const SEMAINE_TYPE = ['travail', 'travail', 'travail', 'travail', 'travail', 'quotidien', 'maison']
const MEMOIRE_REFUS = 90 // jours
const MEMOIRE_PORT = 14 // jours pendant lesquels une tenue portée n'est pas reproposée à l'identique
/** Ce que pèse un retour : beaucoup le jour même, un peu les suivants. */
const POIDS = { chaleur: [4, 1], style: [1, 0.4], piece: [6, 1.5] }
const MAXIMUM = { chaleur: 5, style: 1.5, piece: 6 }

export const RAISONS = { chaud: 'Trop chaud', froid: 'Pas assez chaud', habille: 'Trop habillé', simple: 'Pas assez habillé', couleurs: 'Les couleurs' }

/** Seules les pièces refaites proprement par l'IA apparaissent sur le site ; les autres restent en préparation. */
export const trier = (vetements, ia) => {
  const montree = v => !ia || Boolean(v.propre)
  return { vetements: vetements.filter(montree), enPreparation: vetements.filter(v => !montree(v)) }
}

const HEURE_SOIR = 20
const renseignes = brut => Object.fromEntries(Object.entries(brut ?? {}).filter(([, v]) => v !== null && v !== undefined))
export const completerProfil = (brut = {}) => ({
  ville: '', style: '', eviter: '', frilosite: 0, mannequin: false, ...renseignes(brut),
  heureSoir: Number(brut?.heureSoir) || HEURE_SOIR, semaine: { ...SEMAINE_TYPE, ...brut?.semaine },
})

export const completerPlan = (plan, profil, date) =>
  ({ occasion: profil.semaine[(lireDate(date).getDay() + 6) % 7], note: '', soin: false, autour: '', ville: '', ...renseignes(plan) }) // ville : celle du voyage, sinon celle du profil compte

const CHOISIES = ['moi', 'valise'] // tenues composées ou décidées par toi
/** Une tenue que tu as vraiment choisie : le site ne la remplace plus de lui-même. */
export const estChoisie = tenue => Boolean(tenue?.choisieLe) || CHOISIES.includes(tenue?.propositions?.[tenue.choix ?? 0]?.source)

const ECART_METEO = 5 // °C
const SEUIL_PLUIE = 50
const milieu = m => (m.min + m.max) / 2
/** Ce qu'on garde de la météo avec une tenue, pour savoir plus tard si elle convient encore. */
export const tempsRetenu = meteo => (meteo ? { min: meteo.min, max: meteo.max, pluie: meteo.pluie } : null)
const TEMPS_SUPPOSE = { min: 17, max: 17, pluie: 0 } // celui d'une tenue composée sans météo
/** `avant` vaut null si la météo manquait ; il est absent des tenues plus anciennes, qu'on laisse tranquilles. */
export function tempsChange(avant, apres) {
  if (avant === undefined || !apres) return false
  const prevu = avant ?? TEMPS_SUPPOSE
  return Math.abs(milieu(prevu) - milieu(apres)) >= ECART_METEO || (prevu.pluie < SEUIL_PLUIE && apres.pluie >= SEUIL_PLUIE)
}

const borner = (n, max) => Math.max(-max, Math.min(max, n))

/** Les refus expliqués deviennent des réglages : plus léger, moins habillé, sans cette pièce, sans ces deux couleurs ensemble. */
export function apprendre(refus, date, occasion) {
  const recents = refus.filter(r => r.date && Math.abs(ecartJours(r.date, date)) <= MEMOIRE_REFUS)
  const peser = (quoi, r) => POIDS[quoi][r.date === date ? 0 : 1]
  const bilan = (quoi, plus, moins, liste) => borner(liste.reduce((s, r) =>
    s + (r.raison === plus ? peser(quoi, r) : r.raison === moins ? -peser(quoi, r) : 0), 0), MAXIMUM[quoi])
  const compter = (cle, valeur) => recents.filter(r => r.raison === cle && valeur(r)).reduce((m, r) => m.set(valeur(r), (m.get(valeur(r)) ?? 0) + (cle === 'piece' ? peser('piece', r) : 1)), new Map())
  return {
    ecartChaleur: bilan('chaleur', 'chaud', 'froid', recents), // tenue trop chaude → on s'habille comme s'il faisait plus doux
    ecartStyle: bilan('style', 'simple', 'habille', recents.filter(r => r.occasion === occasion)),
    piecesRefusees: new Map([...compter('piece', r => r.piece)].map(([id, n]) => [id, Math.min(MAXIMUM.piece, n)])),
    pairesRefusees: compter('couleurs', r => r.paire),
    refusGout: refus.filter(r => !r.raison || r.raison === 'couleurs').map(r => r.items),
  }
}

/** Les pièces écartées pour ce jour-là : « pas cette pièce » vaut au moins jusqu'au lendemain. */
export const refuseesCeJour = (refus, date) => new Set(refus.filter(r => r.date === date && r.piece).map(r => r.piece))

export const porteesRecemment = (historique, date) => historique
  .filter(t => estPortee(t) && t.date !== date && Math.abs(ecartJours(t.date, date)) <= MEMOIRE_PORT).map(t => signature(t.items))

const enMiroir = ({ date, items }, jour) => ({ items, date: date < jour ? date : ajouterJours(jour, -ecartJours(jour, date)) })

/**
 * @param contexte vetements, meteo, profil, plan, date, historique, refus, looks, exclues,
 *   et `prevues` : les tenues déjà choisies pour les jours voisins ({date, items}).
 */
export function composerSansIA(contexte, n, autour = []) {
  const { meteo, plan, profil, vetements, historique = [], refus = [], looks = [], exclues = [], prevues = [], date } = contexte
  const { gouts: envies, voulues, exclues: ecartees } = lireEnvies({ note: plan.note, style: profil.style, eviter: profil.eviter }, vetements)
  const { piecesRefusees, ...appris } = apprendre(refus, date, plan.occasion)
  const gouts = new Map(vetements.map(v => [v.id, (envies.get(v.id) ?? 0) - (piecesRefusees.get(v.id) ?? 0)]))
  const permises = vetements.filter(v => autour.includes(v.id) || !ecartees.has(v.id))
  const choix = manques(permises).length ? vetements : permises
  const raison = expliquer(meteo, plan.occasion)
  const expliquerAussi = items => {
    const suivies = vetements.filter(v => (voulues.has(v.id) || autour.includes(v.id)) && items.includes(v.id)).map(v => v.nom)
    return suivies.length ? `${raison} Comme demandé : ${suivies.join(', ')}.` : raison
  }
  const proposer = interdites => proposerTenues(choix, {
    ...contexte, ...appris, gouts, voulues, occasion: plan.occasion, soin: plan.soin, frilosite: Number(profil.frilosite) || 0,
    historique: [...historique, ...prevues.map(t => enMiroir(t, date))], prevues: prevues.map(t => t.items),
    exclues: interdites, refus: refus.map(r => r.items), coeurs: looks.map(l => l.items),
  }, n, autour)
  const neuves = proposer([...exclues, ...prevues.map(t => signature(t.items)), ...porteesRecemment(historique, date)])
  const tenues = neuves.length ? neuves : proposer(exclues) // petite garde-robe : remettre une tenue vaut mieux que rien
  return tenues.map(items => ({ items, titre: nommerTenue(items, vetements), pourquoi: expliquerAussi(items), source: 'regles' }))
}
