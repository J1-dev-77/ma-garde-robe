// Actions : météo, tenues du jour, tenues enregistrées.
import { manques, normaliserMeteo, paireCouleurs, signature } from './moteur.js'
import { composerSansIA, porteesRecemment, refuseesCeJour, tempsRetenu } from './regles.js'
import { messageErreur, styliste } from './ia.js'
import { chercherMeteo } from './meteo.js'
import { comprendre, comprendreVoyage } from './demande.js'
import { preparerVoyage } from './voyage.js'
import { listeManques } from './vues/commun.js'
import { annoncer, changer, contexteStyliste, ecrire, etat, lecture, occuper, stock } from './etat.js'

const PROPOSITIONS = 5
export const SANS_NOM = 'Ma tenue'
const FRAICHEUR_METEO = 12 * 3600 * 1000
const QUOTAS = ['quota_du_jour', 'limite_du_jour']
const RAISONS_A_REFAIRE = ['chaud', 'froid', 'habille', 'simple', 'piece'] // les autres idées ont sans doute le même défaut
const SANS_IA = 'Tenues composées sans l’IA. Elle revient cette nuit.'
let iaEpuisee = '' // jour (UTC, comme le quota) où l'IA a dit stop : inutile de la redemander avant demain
let autoFaite = ''
let meteoDemandee = ''
let dejaVues = {} // date → signatures proposées pendant cette visite

export async function actualiserMeteo() {
  const { date, ville } = lecture()
  if (!ville) return
  changer({ occupe: `Recherche de la météo à ${ville}…` })
  const meteo = await chercherMeteo(ville, date)
  if (!meteo) return annoncer('Pas encore de prévision pour ce jour. Tu peux la saisir à la main.')
  await ecrire(stock.enregistrer('meteo', date, { ...meteo, date, ville, maj: Date.now() }))
}

const meteoFraiche = ({ meteoJour: m, ville }) =>
  Boolean(m) && (m.origine === 'main' || (m.ville === ville && Date.now() - m.maj < FRAICHEUR_METEO))

const jourQuota = () => new Date().toISOString().slice(0, 10)

/** L'IA d'abord ; les règles du site prennent le relais s'il ne répond pas. */
export async function chercherTenues(n, exclues, autour = []) {
  const brut = contexteStyliste(exclues)
  const refusees = refuseesCeJour(brut.refus, brut.date)
  const gardees = brut.vetements.filter(v => autour.includes(v.id) || !refusees.has(v.id))
  const contexte = { ...brut, vetements: manques(gardees).length ? brut.vetements : gardees }
  const epuisee = iaEpuisee === jourQuota()
  let alerte = ''
  if (etat.ia && !epuisee) {
    try {
      const propositions = await styliste({ ...contexte, exclues: [...exclues, ...porteesRecemment(contexte.historique, contexte.date)] }, n, autour)
      if (propositions.length) return { propositions: propositions.map(p => ({ ...p, source: 'ia' })), alerte }
    } catch (erreur) {
      const quota = QUOTAS.includes(erreur?.code)
      if (quota) iaEpuisee = jourQuota()
      alerte = quota ? SANS_IA : messageErreur(erreur)
    }
  }
  const propositions = composerSansIA(contexte, n, autour)
  return { propositions, alerte }
}

/** Un jour déjà porté fait partie de ton historique : on ne le recompose pas par mégarde. */
function dejaPortee() {
  const { tenues, date } = lecture()
  if (!tenues.find(t => t.id === date)?.porteeLe) return false
  annoncer('Tu portes déjà une tenue ce jour-là. Touche « Annuler » sous la tenue pour en changer.')
  return true
}

/** De nouvelles tenues remplacent celles d'une partie en cours : la finir effacerait les nouvelles. */
export const fermerPartie = date => { if (etat.choix?.date === date) changer({ choix: null }) }

/** Ton autre appareil, ou le réveil du soir, a pu préparer ce jour entre-temps : sa tenue reste. */
async function dejaFaiteAilleurs(date) {
  try { await stock.recharger() } catch (erreur) { console.error('tenue du jour', erreur); return false }
  return lecture().tenues.some(t => t.id === date)
}

/** `neuf` : la demande a changé, on repart sans écarter ce qui a déjà été proposé. */
export function faireTenues({ neuf = false, auto = false } = {}) {
  const absentes = manques(lecture().vetements)
  if (absentes.length) return annoncer(`Il manque ${listeManques(absentes)} pour composer une tenue. Ajoute une pièce ou remets celles du lavage.`)
  if (dejaPortee()) return undefined
  return occuper('Composition de tes tenues…', async () => {
    const depart = lecture()
    if (!meteoFraiche(depart)) {
      // Une météo indisponible n'empêche pas de proposer une tenue.
      try { await actualiserMeteo() } catch (erreur) { annoncer(`Météo non actualisée : ${messageErreur(erreur)}`) }
    }
    changer({ occupe: 'Composition de tes tenues…' })
    const { date, plan, tenues, meteoJour } = lecture()
    const actuelles = (tenues.find(t => t.id === date)?.propositions ?? []).map(p => signature(p.items))
    const refusees = etat.refus.filter(r => r.date === date).map(r => signature(r.items))
    const vues = [...new Set([...(neuf ? [] : [...(dejaVues[date] ?? []), ...actuelles]), ...refusees])]
    const { propositions, alerte } = await chercherTenues(PROPOSITIONS, vues, plan.autour ? [plan.autour] : [])
    if (!propositions.length) {
      dejaVues = { ...dejaVues, [date]: [] }
      return annoncer('Tu as vu toutes les combinaisons possibles. Ajoute des pièces pour plus de choix.')
    }
    dejaVues = { ...dejaVues, [date]: [...vues, ...propositions.map(p => signature(p.items))] }
    if (auto && await dejaFaiteAilleurs(date)) return undefined
    fermerPartie(date)
    const ok = await ecrire(stock.enregistrer('tenues', date, {
      date, propositions, choix: 0, items: propositions[0].items, occasion: plan.occasion, temps: tempsRetenu(meteoJour), cree: Date.now(),
    }))
    if (ok && alerte) annoncer(alerte) // seulement une fois les tenues vraiment à l'écran
    return ok
  })
}

/** Pour le choix du soir : écarte les idées avec une pièce au lavage et complète jusqu'à cinq. */
export function completerIdees() {
  const { date, plan, tenues, vetements, meteoJour } = lecture()
  const tenue = tenues.find(t => t.id === date)
  if (!tenue || tenue.porteeLe) return undefined
  const propres = new Set(vetements.filter(v => v.dispo !== false).map(v => v.id))
  const bonnes = tenue.propositions.filter(p => p.items.every(id => propres.has(id)))
  if (bonnes.length >= PROPOSITIONS) return undefined
  return occuper('Je cherche d’autres idées…', async () => {
    const connues = new Set([...tenue.propositions, ...etat.refus.filter(r => r.date === date)].map(p => signature(p.items)))
    const { propositions: neuves } = await chercherTenues(PROPOSITIONS - bonnes.length, [...connues], plan.autour ? [plan.autour] : [])
    const propositions = [...bonnes, ...neuves.filter(p => !connues.has(signature(p.items)))]
    if (!propositions.length) return undefined
    const choix = Math.max(0, propositions.findIndex(p => signature(p.items) === signature(tenue.items)))
    return ecrire(stock.modifier('tenues', date, { propositions, choix, items: propositions[choix].items, temps: tempsRetenu(meteoJour) }))
  })
}

/** Sur l'écran Tenue : prépare les tenues de demain, ou la météo qui leur manque. Un seul essai de chaque par jour. */
export function tenuesAutomatiques() {
  const e = lecture()
  if (!e.pret || e.occupe || e.semaine || !['', '#tenue'].includes(location.hash)) return
  if (manques(e.vetements).length) return
  if (e.decalage === 1 && !e.tenues.some(t => t.id === e.date) && autoFaite !== e.date) {
    autoFaite = e.date
    faireTenues({ auto: true })
  } else if (e.ville && !meteoFraiche(e) && meteoDemandee !== `${e.date} ${e.ville}`) {
    meteoDemandee = `${e.date} ${e.ville}`
    occuper('Recherche de la météo…', actualiserMeteo)
  }
}

export async function porter(index) {
  const { tenues, date } = lecture()
  const items = tenues.find(t => t.id === date)?.propositions?.[index]?.items
  if (!items) return undefined
  const ok = await ecrire(stock.modifier('tenues', date, { choix: index, items, choisieLe: Date.now(), porteeLe: null, semaine: null }))
  if (ok) annoncer('C’est noté : cette tenue est maintenant la tienne.')
  return ok
}

/** Écarte une tenue. Dire pourquoi (`raison`, ou une `piece`) corrige aussitôt les suivantes. */
export async function refuser(index, { raison = '', piece = '' } = {}) {
  if (etat.occupe) return undefined
  const { tenues, date, plan, vetements } = lecture()
  const tenue = tenues.find(t => t.id === date)
  const refusee = tenue?.propositions?.[index]
  if (!refusee) return undefined
  if (!(await ecrire(stock.ajouter('refus', {
    items: refusee.items, date, occasion: plan.occasion, cree: Date.now(), ...(raison && { raison }), ...(piece && { piece }),
    ...(raison === 'couleurs' && { paire: paireCouleurs(vetements.filter(v => refusee.items.includes(v.id))) }),
  })))) return undefined
  const propositions = tenue.propositions.filter((_, i) => i !== index)
  if (!propositions.length) return (await ecrire(stock.supprimer('tenues', date))) ? faireTenues() : undefined
  const choix = tenue.choix === index ? 0 : tenue.choix - (tenue.choix > index ? 1 : 0)
  const ok = await ecrire(stock.modifier('tenues', date, { propositions, choix, items: propositions[choix].items, porteeLe: null, ...(tenue.choix === index && { choisieLe: null }) }))
  return ok && RAISONS_A_REFAIRE.includes(raison) ? faireTenues() : ok
}

export const lookDe = items => etat.looks.find(l => signature(l.items) === signature(items))

/** Enregistre la tenue dans la garde-robe, ou l'en retire si elle y est déjà. */
export async function basculerLook({ items, titre }) {
  const existant = lookDe(items)
  if (existant) return ecrire(stock.supprimer('looks', existant.id))
  let id = ''
  const ok = await ecrire(stock.ajouter('looks', { items, titre, occasion: lecture().plan.occasion, cree: Date.now() }).then(cree => { ({ id } = cree) }))
  if (ok) annoncer('Tenue enregistrée dans le Dressing, onglet Tenues.')
  return ok && id
}

/** Garde une tenue du Studio, et renvoie l'identifiant d'une nouvelle : met à jour celle qu'on retouchait, sinon en crée une nouvelle. */
export async function garderTenue({ items, titre, lookId = '' }) {
  const retouchee = etat.looks.find(l => l.id === lookId)
  const pareille = lookDe(items)
  if (pareille && pareille.id !== lookId) {
    if (titre === SANS_NOM || titre === pareille.titre) return annoncer('Cette tenue est déjà enregistrée.')
    return (await ecrire(stock.modifier('looks', pareille.id, { titre }))) && annoncer('Tenue renommée.')
  }
  if (!retouchee) return basculerLook({ items, titre })
  return (await ecrire(stock.modifier('looks', lookId, { items, titre }))) && annoncer('Tenue mise à jour.')
}

/** Met une tenue (Studio ou enregistrée) au programme du jour affiché. */
export async function programmer({ items, titre }) {
  if (dejaPortee()) return undefined
  const { date, plan, tenues } = lecture()
  const pieces = items.map(id => etat.vetements.find(v => v.id === id)).filter(Boolean)
  const absentes = manques(pieces.map(v => ({ ...v, dispo: true })))
  if (absentes.length) { annoncer(`Il manque ${listeManques(absentes)} pour porter cette tenue.`); return undefined }
  const autres = (tenues.find(t => t.id === date)?.propositions ?? []).filter(p => signature(p.items) !== signature(items))
  const ok = await ecrire(stock.enregistrer('tenues', date, {
    date, propositions: [{ items, titre: titre || SANS_NOM, pourquoi: 'Tu as composé cette tenue toi-même.', source: 'moi' }, ...autres].slice(0, PROPOSITIONS),
    choix: 0, items, occasion: plan.occasion, cree: Date.now(),
  }))
  if (!ok) return undefined
  fermerPartie(date)
  location.hash = '#tenue'
  const sales = pieces.filter(v => v.dispo === false).map(v => v.nom)
  if (sales.length) annoncer(`Attention, au lavage : ${sales.join(', ')}.`)
  return ok
}

export function enregistrerPlan(morceau) {
  const { date, plan } = lecture()
  return ecrire(stock.enregistrer('plans', date, { occasion: plan.occasion, note: plan.note, soin: plan.soin, autour: plan.autour, ville: plan.ville, ...morceau, date }))
}

/** « Demain il fait 12 degrés, je veux être beau au travail » → jour, météo, occasion, puis tenues. */
export async function demander(texte) {
  if (etat.occupe) return undefined
  const voyage = comprendreVoyage(texte)
  if (voyage) return preparerVoyage(voyage)
  const { occasion, decalage, soin, temperature, pluie } = comprendre(texte)
  if (temperature && !normaliserMeteo(temperature)) return annoncer('Cette température semble incorrecte. Corrige ta phrase.')
  if (decalage !== undefined) changer({ decalage })
  if (dejaPortee()) return undefined
  const { date, plan, meteoJour: avant } = lecture()
  const saisie = await ecrire(stock.enregistrer('plans', date, { occasion: occasion ?? plan.occasion, note: texte, soin, autour: '', ville: plan.ville, date }))
  if (!saisie) return undefined
  if (temperature || pluie !== null) {
    // « Il pleut » sans température : la prévision de la ville donne le reste.
    if (!temperature && !meteoFraiche(lecture())) await occuper('Recherche de la météo…', actualiserMeteo)
    const { meteoJour } = lecture()
    const base = temperature ?? (meteoJour && { min: meteoJour.min, max: meteoJour.max })
    const meteo = base && { ...base, pluie: pluie ?? meteoJour?.pluie ?? 0, vent: meteoJour?.vent ?? 0, resume: '', sources: [], origine: 'main', phrase: true, date, maj: Date.now() }
    if (meteo && !(await ecrire(stock.enregistrer('meteo', date, meteo)))) return undefined
  } else if (avant?.phrase) await ecrire(stock.supprimer('meteo', date)) // la météo dite dans la phrase d'avant ne compte plus
  return faireTenues({ neuf: true })
}

/** Changer d'occasion recompose aussitôt les tenues. Une phrase qui disait une autre occasion ne compte plus. */
export async function changerOccasion(occasion) {
  if (dejaPortee()) return
  const dite = comprendre(lecture().plan.note).occasion
  if (await enregistrerPlan({ occasion, ...(dite && dite !== occasion && { note: '', soin: false }) })) await faireTenues({ neuf: true })
}

/** Des tenues construites autour d'une pièce, pour le jour affiché. */
export async function tenuesAvec(id) {
  if (etat.occupe) return undefined
  const piece = etat.vetements.find(v => v.id === id)
  if (piece?.dispo === false) return annoncer('Cette pièce est au lavage.')
  const { tenues, date } = lecture()
  changer({ semaine: false, ...(tenues.find(t => t.id === date)?.porteeLe && { decalage: 1 }) })
  if (dejaPortee() || !(await enregistrerPlan({ autour: id }))) return undefined
  location.hash = '#tenue'
  return faireTenues({ neuf: true })
}

export async function sansPieceImposee() {
  if (!etat.occupe && await enregistrerPlan({ autour: '' })) await faireTenues({ neuf: true })
}
