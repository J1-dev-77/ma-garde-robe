// Actions : la semaine d'un coup d'œil et la valise.
import { ajouterJours, manques, normaliserMeteo } from './moteur.js'
import { composerSansIA, apprendre, refuseesCeJour, tempsRetenu } from './regles.js'
import { lireEnvies } from './envies.js'
import { preparerValise } from './valise.js'
import { chercherMeteos } from './meteo.js'
import { messageErreur } from './ia.js'
import { annoncer, changer, contexteStyliste, ecrire, etat, lecture, occuper, stock } from './etat.js'

export const JOURS_SEMAINE = [0, 1, 2, 3, 4, 5, 6]
const IDEES_PAR_JOUR = 3

/** Une tenue que tu n'as ni choisie ni portée peut être refaite. */
const refaisable = t => t.semaine && !t.porteeLe

async function meteosSemaine() {
  const { profil } = lecture()
  if (!profil.ville) return
  const jours = JOURS_SEMAINE.map(j => lecture(j))
  try {
    const { jours: trouves } = await chercherMeteos(profil.ville, jours.map(j => j.date))
    const aEcrire = trouves.filter(t => jours.find(j => j.date === t.date)?.meteoJour?.origine !== 'main' && !lecture(jours.findIndex(j => j.date === t.date)).plan.ville)
    await Promise.all(aEcrire.map(({ date, meteo }) => ecrire(stock.enregistrer('meteo', date, { ...meteo, date, ville: profil.ville, maj: Date.now() }))))
  } catch (erreur) { annoncer(`Météo non actualisée : ${messageErreur(erreur)}`) }
}

/** Remplit les jours sans tenue. Sans l'IA, pour garder son quota : sept demandes d'un coup le videraient vite. */
export function preparerSemaine({ refaire = false } = {}) {
  if (manques(lecture().vetements).length) return undefined
  return occuper('Préparation de ta semaine…', async () => {
    await meteosSemaine()
    const depart = JOURS_SEMAINE.map(j => ({ j, date: lecture(j).date, tenue: etat.tenues.find(t => t.id === lecture(j).date) }))
    const aFaire = depart.filter(({ tenue }) => !tenue || (refaire && refaisable(tenue)))
    const dates = new Set(depart.map(d => d.date))
    let prevues = depart.filter(d => !aFaire.includes(d)).map(({ date, tenue }) => ({ date, items: tenue.items }))
    for (const { j, date, tenue } of aFaire) {
      const contexte = contexteStyliste(refaire && tenue ? tenue.propositions.map(p => [...p.items].sort().join('+')) : [], j)
      const refusees = refuseesCeJour(contexte.refus, date)
      const gardees = contexte.vetements.filter(v => !refusees.has(v.id))
      const propositions = composerSansIA({
        ...contexte, vetements: manques(gardees).length ? contexte.vetements : gardees,
        historique: contexte.historique.filter(t => !dates.has(t.date)), prevues,
      }, IDEES_PAR_JOUR, contexte.plan.autour ? [contexte.plan.autour] : [])
      if (!propositions.length) continue
      const { items } = propositions[0]
      if (etat.choix?.date === date) changer({ choix: null })
      if (!(await ecrire(stock.enregistrer('tenues', date, { date, propositions, choix: 0, items, occasion: contexte.plan.occasion, semaine: true, temps: tempsRetenu(contexte.meteo), cree: Date.now() })))) return undefined
      prevues = [...prevues, { date, items }]
    }
    return true
  })
}

export const valiseEnCours = () => etat.reglages.find(r => r.id === 'valise')

async function meteoVoyage(destination, dates, aujourdhui) {
  try { return await chercherMeteos(destination, dates, aujourdhui) } catch (erreur) {
    if (erreur?.code === 'ville_inconnue') throw erreur
    annoncer('Météo indisponible : valise préparée pour un temps doux.')
    return { lieu: destination, estimee: false, jours: [] }
  }
}

/** @param {{destination: string, duree: number, dans?: number, debut?: string, occasion?: string}} voyage */
export function preparerVoyage({ destination, duree, dans = 1, debut, occasion = 'quotidien' }) {
  if (manques(lecture().vetements).length) return annoncer('Ajoute d’abord au moins un haut, un bas et des chaussures.')
  return occuper('Préparation de ta valise…', async () => {
    const { aujourdhui, profil, vetements, refus, looks } = lecture()
    const depart = debut || ajouterJours(aujourdhui, dans)
    const dates = Array.from({ length: duree }, (_, i) => ajouterJours(depart, i))
    const { lieu, estimee, jours } = await meteoVoyage(destination, dates, aujourdhui)
    const { gouts } = lireEnvies({ style: profil.style, eviter: profil.eviter }, vetements)
    const { piecesRefusees, ...appris } = apprendre(refus, depart, occasion)
    const { tenues, pieces } = preparerValise(vetements, dates.map(date => ({ date, meteo: normaliserMeteo(jours.find(j => j.date === date)?.meteo) })), {
      ...appris, occasion, frilosite: Number(profil.frilosite) || 0, refus: refus.map(r => r.items), coeurs: looks.map(l => l.items),
      gouts: new Map(vetements.map(v => [v.id, (gouts.get(v.id) ?? 0) - (piecesRefusees.get(v.id) ?? 0)])),
    })
    if (!tenues.length) return annoncer('Impossible de composer cette valise avec les pièces disponibles.')
    if (!(await ecrire(libererJours(valiseEnCours())))) return undefined
    const ok = await ecrire(stock.enregistrer('reglages', 'valise', { destination: lieu, debut: depart, duree, occasion, estimee, tenues, pieces, prises: [], cree: Date.now() }))
    if (!ok) return undefined
    changer({ semaine: true })
    location.hash = '#tenue'
    return true
  }).then(fait => { if (fait) document.getElementById('valise')?.scrollIntoView({ block: 'start' }) })
}

let coches = Promise.resolve()
/** Une coche après l'autre : deux appuis rapides ne doivent pas s'écraser. */
export function cocherPiece(id) {
  coches = coches.then(() => {
    const { prises = [] } = valiseEnCours() ?? {}
    return ecrire(stock.modifier('reglages', 'valise', { prises: prises.includes(id) ? prises.filter(x => x !== id) : [...prises, id] }))
  })
  return coches
}

/** Les tenues du voyage deviennent celles de ces jours-là, avec la météo de la destination. */
export async function programmerValise() {
  const valise = valiseEnCours()
  if (!valise || etat.occupe) return undefined
  const { aujourdhui } = lecture()
  const portees = new Set(etat.tenues.filter(t => t.porteeLe).map(t => t.id))
  const titre = `À ${valise.destination.split(',')[0]}`
  const jours = valise.tenues.filter(t => t.date >= aujourdhui && !portees.has(t.date))
  if (jours.some(j => j.date === etat.choix?.date)) changer({ choix: null })
  for (const { date, items, meteo } of jours) {
    const ok = await ecrire(Promise.all([
      stock.enregistrer('tenues', date, { date, propositions: [{ items, titre, pourquoi: 'Prévue dans ta valise.', source: 'valise' }], choix: 0, items, occasion: valise.occasion, cree: Date.now() }),
      stock.enregistrer('plans', date, { occasion: valise.occasion, note: '', soin: false, autour: '', ville: valise.destination, date }),
      // Une météo estimée d'après l'an dernier n'est pas gardée : la vraie prévision la remplacera à l'approche du départ.
      ...(meteo && !valise.estimee ? [stock.enregistrer('meteo', date, { ...meteo, date, sources: ['https://open-meteo.com/'], origine: 'web', ville: valise.destination, maj: valise.cree })] : []),
    ]))
    if (!ok) return undefined
  }
  if (!jours.length) return annoncer('Ce voyage est déjà passé.')
  return annoncer('Les tenues du voyage sont au programme de ces jours-là.')
}

/** Les jours à venir d'un voyage annulé ou refait retrouvent ta ville et des tenues ordinaires. */
async function libererJours(valise) {
  if (!valise) return
  const { aujourdhui } = lecture()
  const dates = new Set(valise.tenues.map(t => t.date).filter(d => d >= aujourdhui))
  const plans = etat.plans.filter(p => dates.has(p.id) && p.ville === valise.destination)
  const tenues = etat.tenues.filter(t => dates.has(t.id) && !t.porteeLe && t.propositions?.[t.choix ?? 0]?.source === 'valise')
  await Promise.all([...plans.map(p => stock.supprimer('plans', p.id)), ...tenues.map(t => stock.supprimer('tenues', t.id))])
}

export async function viderValise() {
  const valise = valiseEnCours()
  if (!valise || etat.occupe) return undefined
  return (await ecrire(libererJours(valise))) && ecrire(stock.supprimer('reglages', 'valise'))
}
