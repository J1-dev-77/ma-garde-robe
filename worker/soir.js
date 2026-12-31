// Chaque soir : la météo de demain, une tenue si elle manque, puis une notification.
import { ajouterJours, manques, normaliserMeteo, normaliserVetement, plage } from '../public/js/moteur.js'
import { completerPlan, completerProfil, composerSansIA, estChoisie, porteesRecemment, refuseesCeJour, tempsChange, tempsRetenu, trier } from '../public/js/regles.js'
import { styliste } from '../public/js/ia.js'
import { lireEnvies } from '../public/js/envies.js'
import { chercherMeteo } from '../public/js/meteo.js'
import { lireJson } from '../public/js/serveur.js'
import { demanderTexte } from './ia.js'
import { prevenir } from './push.js'

const FUSEAU = 'Europe/Paris'
const IDEES = 5
const IDEES_SANS_IA = 1 // le calcul gratuit du serveur est court ; « Une autre tenue » en donne d'autres
const PIECES_PAR_CATEGORIE = 4
const SEUIL_PLUIE = 50

export const heureLocale = instant => Number(new Date(instant).toLocaleString('en-GB', { timeZone: FUSEAU, hour: '2-digit', hour12: false }))
export const dateLocale = instant => new Date(instant).toLocaleDateString('en-CA', { timeZone: FUSEAU })

const avecPieces = d => Array.isArray(d.items) // un document abîmé ne doit pas priver de la notification

async function lireDocuments(env) {
  const { results } = await env.BASE.prepare('SELECT collection, id, donnees FROM documents').all()
  const collection = nom => results.filter(l => l.collection === nom).map(l => ({ ...JSON.parse(l.donnees), id: l.id }))
  const parDate = nom => collection(nom).sort((a, b) => (a.date < b.date ? 1 : -1))
  return {
    vetements: trier(collection('vetements').map(v => ({ ...v, ...normaliserVetement(v) })), Boolean(env.AI)).vetements,
    tenues: parDate('tenues').filter(avecPieces), meteo: collection('meteo'), plans: collection('plans'),
    refus: collection('refus').filter(avecPieces).sort((a, b) => b.cree - a.cree), looks: collection('looks').filter(avecPieces),
    profil: completerProfil(collection('reglages').find(r => r.id === 'profil')),
  }
}

const INSERER = 'INSERT INTO documents (collection, id, donnees) VALUES (?1, ?2, ?3) ON CONFLICT (collection, id) DO'
const champ = nom => `json_extract(documents.donnees, '$.${nom}')`

/** Garde une météo trouvée, sauf si tu en as saisi une à la main entre-temps. */
const garderMeteo = (env, date, donnees) => env.BASE.prepare(`${INSERER} UPDATE SET donnees = ?3 WHERE ${champ('origine')} IS NOT 'main'`)
  .bind('meteo', date, JSON.stringify(donnees)).run()

/** Garde une tenue. `prevue` est celle à refaire : si elle a bougé pendant la composition, c'est ton choix qui reste. */
function garderTenue(env, date, donnees, prevue) {
  const texte = JSON.stringify(donnees)
  if (!prevue) return env.BASE.prepare(`${INSERER} NOTHING`).bind('tenues', date, texte).run()
  return env.BASE.prepare(`${INSERER} UPDATE SET donnees = ?3 WHERE ${champ('choisieLe')} IS NULL AND ${champ('porteeLe')} IS NULL AND ${champ('cree')} IS ?4`)
    .bind('tenues', date, texte, prevue.cree ?? null).run()
}

async function meteoDe(env, { meteo, profil, plans }, date) {
  const ville = plans.find(p => p.id === date)?.ville || profil.ville // en voyage, la météo de là-bas
  const connue = meteo.find(m => m.id === date && (m.origine === 'main' || m.ville === ville))
  if (connue?.origine === 'main' || !ville) return normaliserMeteo(connue)
  try {
    const neuve = await chercherMeteo(ville, date)
    if (neuve) await garderMeteo(env, date, { ...neuve, date, ville, maj: Date.now() })
    return normaliserMeteo(neuve ?? connue)
  } catch (erreur) {
    console.error('météo du soir', erreur?.code ?? erreur)
    return normaliserMeteo(connue)
  }
}

/** Moins de pièces par catégorie, en gardant celles demandées, une veste de pluie s'il le faut, puis les moins vues : le calcul reste très court. */
function alleger(vetements, tenues, { autour, note, pluie }) {
  const { voulues } = lireEnvies({ note }, vetements)
  const abri = pluie ? vetements.find(v => v.cat === 'veste' && v.pluie && v.dispo !== false)?.id : ''
  const utile = v => autour.includes(v.id) || voulues.has(v.id) || v.id === abri
  const vues = new Map()
  tenues.slice(0, 7).flatMap(t => t.items).forEach(id => vues.set(id, (vues.get(id) ?? 0) + 1))
  const tries = [...vetements].filter(v => v.dispo !== false).sort((a, b) => utile(b) - utile(a) || (vues.get(a.id) ?? 0) - (vues.get(b.id) ?? 0))
  return tries.filter((v, i) => tries.slice(0, i).filter(x => x.cat === v.cat).length < PIECES_PAR_CATEGORIE)
}

async function composerPour(env, donnees, date, meteo, peutDemander) {
  const { profil, tenues: historique, refus, looks } = donnees
  const plan = completerPlan(donnees.plans.find(p => p.id === date), profil, date)
  const refusees = refuseesCeJour(refus, date)
  const gardees = donnees.vetements.filter(v => !refusees.has(v.id))
  const vetements = manques(gardees).length ? donnees.vetements : gardees
  const autour = vetements.some(v => v.id === plan.autour && v.dispo !== false) ? [plan.autour] : []
  const contexte = { vetements, meteo, profil, plan, date, historique, refus, looks, exclues: porteesRecemment(historique, date) }
  if (env.AI && await peutDemander()) {
    try {
      const demander = async consigne => {
        const { texte, code } = await demanderTexte(env, { consigne, photos: [] })
        if (code) throw Object.assign(new Error(code), { code })
        return lireJson(texte)
      }
      const propositions = (await styliste(contexte, IDEES, autour, demander)).map(p => ({ ...p, source: 'ia' }))
      if (propositions.length) return { plan, propositions }
    } catch (erreur) { console.error('styliste du soir', erreur?.code ?? erreur) }
  }
  return { plan, propositions: composerSansIA({ ...contexte, vetements: alleger(vetements, historique, { autour, note: plan.note, pluie: meteo?.pluie >= SEUIL_PLUIE }) }, IDEES_SANS_IA, autour) }
}

export function annonceDe(tenue, meteo, complete = true) {
  const { titre } = tenue.propositions?.[tenue.choix ?? 0] ?? {}
  const temps = meteo ? `${plage(meteo)}${meteo.pluie >= SEUIL_PLUIE ? ', pluie probable' : ''}.` : ''
  if (!estChoisie(tenue)) return { titre: 'Choisis ta tenue de demain', corps: ['Tes idées t’attendent.', temps].filter(Boolean).join(' ') }
  if (!complete) return { titre: 'Une pièce de ta tenue manque', corps: ['Elle est au lavage ou n’est plus dans le dressing. Choisis une autre tenue.', temps].filter(Boolean).join(' ') }
  return { titre: 'Ta tenue de demain est prête', corps: [titre && `${titre}.`, temps].filter(Boolean).join(' ') || 'Ouvre ton dressing pour la voir.' }
}

/** @param peutDemander dit si l'IA peut encore être appelée aujourd'hui (garde-fou du site) */
export async function preparerSoir(env, instant, peutDemander) {
  const reglages = await env.BASE.prepare("SELECT donnees FROM documents WHERE collection = 'reglages' AND id = 'profil'").first()
  if (heureLocale(instant) !== completerProfil(JSON.parse(reglages?.donnees ?? '{}')).heureSoir) return 'pas l’heure' // réveillé chaque heure, il n'agit qu'à celle du profil
  const donnees = await lireDocuments(env)
  if (manques(donnees.vetements).length) return 'dressing incomplet'
  const demain = ajouterJours(dateLocale(instant), 1)
  const meteo = await meteoDe(env, donnees, demain)
  const prevue = donnees.tenues.find(t => t.id === demain)
  const disponibles = new Set(donnees.vetements.filter(v => v.dispo !== false).map(v => v.id))
  // Une pièce est partie au lavage, ou le temps annoncé n'est plus celui pour lequel elle était pensée.
  const complete = tenue => (tenue.items ?? []).every(id => disponibles.has(id))
  const depassee = prevue && (!complete(prevue) || tempsChange(prevue.temps, meteo))
  const aRefaire = Boolean(depassee) && !estChoisie(prevue)
  if (!prevue || aRefaire) {
    const { plan, propositions } = await composerPour(env, donnees, demain, meteo, peutDemander)
    if (!propositions.length && !prevue) return 'aucune tenue'
    if (propositions.length) await garderTenue(env, demain, { date: demain, propositions, choix: 0, items: propositions[0].items, occasion: plan.occasion, temps: tempsRetenu(meteo), cree: Date.now() }, prevue)
  }
  const ligne = await env.BASE.prepare("SELECT donnees FROM documents WHERE collection = 'tenues' AND id = ?").bind(demain).first()
  if (!ligne) return 'tenue supprimée entre-temps'
  const tenue = JSON.parse(ligne.donnees)
  const envoyees = await prevenir(env, annonceDe(tenue, meteo, complete(tenue)))
  return `prête, ${envoyees} notification(s)`
}
