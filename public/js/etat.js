// État partagé de la page, et petites fonctions communes à toutes les actions.
import { ajouterJours, cleDate, normaliserMeteo } from './moteur.js'
import { completerPlan, completerProfil, trier } from './regles.js'
import { messageErreur } from './ia.js'
import { PAUSE_VIDE } from './quota.js'

const DUREE_BANDEAU = 7000
const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1)
export const $ = id => document.getElementById(id)

export const STUDIO_VIDE = { pieces: [], titre: '', lookId: '' }

export let etat = {
  vetements: [], tenues: [], meteo: [], plans: [], refus: [], looks: [], essais: [], reglages: [],
  decalage: 1, semaine: false, // jour affiché (0 = aujourd'hui), ou la vue des sept jours
  choix: null, // partie en cours du choix du soir (duel.js)
  notifications: 'inconnu', onglet: 'pieces', filtre: '', recherche: '', occupe: '', pret: false,
  volet: 'reglages', pause: PAUSE_VIDE, // volet du profil ; pause de l'IA quand son quota est atteint
  ia: false, // l'IA est disponible sur le serveur
  essayage: { items: [], confirmer: false },
  mannequin: { cours: '', echecs: {} }, envois: 0, etiquettes: [],
  studio: STUDIO_VIDE, passe: [], futur: [], choisie: '', avis: null,
}
export let stock = null
let afficher = () => {}

export const brancherAffichage = f => { afficher = f }
export const fournirStock = s => { stock = s }
export const changer = morceau => { etat = { ...etat, ...morceau }; afficher() }

export { trier }

/** État complété de tout ce qui se déduit des données : jour affiché, profil, occasion, météo. */
export function lecture(decalage = etat.decalage) {
  const aujourdhui = cleDate(new Date())
  const date = ajouterJours(aujourdhui, decalage)
  const profil = completerProfil(etat.reglages.find(r => r.id === 'profil'))
  const plan = completerPlan(etat.plans.find(p => p.id === date), profil, date)
  const autour = etat.vetements.some(v => v.id === plan.autour && v.dispo !== false) ? plan.autour : ''
  const ville = plan.ville || profil.ville
  // Une prévision cherchée pour une autre ville ne compte pas.
  const m = etat.meteo.find(x => x.id === date && (x.origine === 'main' || x.ville === ville))
  const propre = normaliserMeteo(m)
  return { ...etat, ...trier(etat.vetements, etat.ia), decalage, aujourdhui, heure: new Date().getHours(), date, profil, ville, plan: { ...plan, autour }, meteoJour: propre && { ...m, ...propre } }
}

/** Ce dont le styliste a besoin. */
export function contexteStyliste(exclues = [], decalage = etat.decalage) {
  const e = lecture(decalage)
  return {
    vetements: e.vetements, meteo: e.meteoJour && normaliserMeteo(e.meteoJour), profil: e.profil, plan: e.plan,
    date: e.date, historique: e.tenues, refus: e.refus, looks: e.looks, exclues,
  }
}

let minuteur = 0
export function annoncer(message, duree = DUREE_BANDEAU) {
  clearTimeout(minuteur)
  // En « popover », le bandeau reste visible au-dessus d'une fiche ouverte.
  $('bandeau').textContent = majuscule(message)
  if ($('bandeau').matches(':popover-open')) $('bandeau').hidePopover()
  if (message) $('bandeau').showPopover()
  if (message && duree) minuteur = setTimeout(() => annoncer(''), duree)
}

/** Exécute une écriture et prévient clairement si elle échoue. */
export async function ecrire(promesse) {
  try {
    await promesse
    return true
  } catch (erreur) {
    console.error('écriture', erreur)
    annoncer(erreur?.code === 'connexion' ? messageErreur(erreur) : 'Enregistrement impossible. Vérifie ta connexion puis réessaie.')
    return false
  }
}

/** Une seule tâche longue à la fois, avec son message d'attente. */
export async function occuper(message, tache) {
  if (etat.occupe) return undefined
  changer({ occupe: message })
  try {
    return await tache()
  } catch (erreur) {
    console.error(message, erreur)
    annoncer(messageErreur(erreur))
    return undefined
  } finally {
    changer({ occupe: '' })
  }
}
