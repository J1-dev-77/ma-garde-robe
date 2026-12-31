// Studio : composer une tenue à la main, avec annulation, idées et note.
import { noterTenue } from './ia.js'
import { chercherTenues } from './tenues.js'
import { avecPiece } from './moteur.js'
import { STUDIO_VIDE, annoncer, changer, contexteStyliste, etat, occuper } from './etat.js'

const MAX_ANNULATIONS = 50
const IDEES = 5
const BROUILLON = 'studio'
const PLACES = {
  veste: [22, 27], maille: [22, 72], haut: [56, 25], piece: [56, 45], bas: [56, 70], chaussures: [84, 82], accessoire: [86, 16],
}
const borner = n => Math.min(94, Math.max(6, n))

/** Chaque modification passe par ici, ce qui la rend annulable. */
function modifier(studio) {
  changer({
    studio, passe: [...etat.passe, etat.studio].slice(-MAX_ANNULATIONS), futur: [], avis: null,
    choisie: studio.pieces.some(p => p.id === etat.choisie) ? etat.choisie : '',
  })
  garderBrouillon()
}

function placer(id, pieces) {
  const cat = etat.vetements.find(v => v.id === id)?.cat
  const [x, y] = PLACES[cat] ?? [50, 50]
  const memes = pieces.filter(p => Math.abs(p.x - x) < 8 && Math.abs(p.y - y) < 8).length
  return { id, x: borner(x + memes * 9), y: borner(y + memes * 9) }
}
const trouver = id => etat.vetements.find(v => v.id === id)
const disposer = ids => ids.reduce((pieces, id) => [...pieces, placer(id, pieces)], [])
/** Les identifiants qui restent quand on ajoute une pièce : une seule par endroit du corps. */
const avec = (ids, id) => avecPiece(ids.map(trouver).filter(Boolean), trouver(id)).map(v => v.id)

export const idsStudio = () => etat.studio.pieces.map(p => p.id).filter(id => etat.vetements.some(v => v.id === id))
export const charger = ({ items, titre, lookId = '' }) => {
  const connus = items.filter(trouver).reduce(avec, [])
  modifier({ ...STUDIO_VIDE, pieces: disposer(connus), titre: titre ?? '', lookId })
}
export const vider = () => modifier(STUDIO_VIDE)
/** Pose une pièce. Celles qui occupaient sa place s'en vont, avec un mot pour le dire. */
function poser(id, retirees = []) {
  const avant = idsStudio().filter(x => !retirees.includes(x))
  const restent = new Set(avec(avant, id))
  const parties = avant.filter(x => !restent.has(x))
  const pieces = etat.studio.pieces.filter(p => restent.has(p.id))
  const ancienne = etat.studio.pieces.find(p => p.id === (retirees[0] ?? parties[0]))
  const memeRayon = ancienne && trouver(ancienne.id)?.cat === trouver(id).cat
  modifier({ ...etat.studio, pieces: [...pieces, memeRayon ? { ...ancienne, id } : placer(id, pieces)] })
  if (parties.length) annoncer(`${trouver(id).nom} remplace ${parties.map(x => trouver(x).nom).join(' et ')}.`)
}
export const ajouterPiece = id => { if (trouver(id) && !idsStudio().includes(id)) poser(id) }
export const retirerPiece = id => modifier({ ...etat.studio, pieces: etat.studio.pieces.filter(p => p.id !== id) })
export const remplacerPiece = (ancien, id) => {
  if (!trouver(id) || idsStudio().includes(id)) return
  poser(id, [ancien])
  changer({ choisie: id })
}
export const devant = id => {
  const piece = etat.studio.pieces.find(p => p.id === id)
  if (piece) modifier({ ...etat.studio, pieces: [...etat.studio.pieces.filter(p => p.id !== id), piece] })
}
export const deplacer = (id, x, y) => modifier({
  ...etat.studio, pieces: etat.studio.pieces.map(p => (p.id === id ? { ...p, x: borner(x), y: borner(y) } : p)),
})
/** La tenue vient d'être enregistrée : la prochaine fois, on la met à jour au lieu d'en créer une autre. */
export function rattacher(lookId) {
  changer({ studio: { ...etat.studio, lookId } })
  garderBrouillon()
}
export const nommer = titre => { if (titre !== etat.studio.titre) modifier({ ...etat.studio, titre }) }

/** La tenue en cours survit à la fermeture de la page : sur téléphone, elle arrive sans prévenir. */
function garderBrouillon() {
  try { localStorage.setItem(BROUILLON, JSON.stringify(etat.studio)) } catch (erreur) { console.error('brouillon', erreur) }
}
export function retrouverBrouillon() {
  try {
    const s = JSON.parse(localStorage.getItem(BROUILLON))
    const pieces = (Array.isArray(s?.pieces) ? s.pieces : []).filter(p => trouver(p?.id) && Number.isFinite(p.x) && Number.isFinite(p.y))
    if (pieces.length) changer({ studio: { pieces, titre: String(s.titre ?? ''), lookId: String(s.lookId ?? '') } })
  } catch (erreur) { console.error('brouillon', erreur) }
}

export function annuler() {
  if (!etat.passe.length) return
  changer({ studio: etat.passe.at(-1), passe: etat.passe.slice(0, -1), futur: [etat.studio, ...etat.futur], avis: null, choisie: '' })
  garderBrouillon()
}
export function retablir() {
  if (!etat.futur.length) return
  changer({ studio: etat.futur[0], futur: etat.futur.slice(1), passe: [...etat.passe, etat.studio], avis: null, choisie: '' })
  garderBrouillon()
}

/** Renvoie des tenues construites autour des pièces posées. */
export const chercherIdees = () => occuper('Recherche d’associations…', async () => {
  const pieces = idsStudio().map(id => etat.vetements.find(v => v.id === id))
  if (pieces.some(v => v.dispo === false)) { annoncer('Une des pièces posées est au lavage. Retire-la pour avoir des idées.'); return [] }
  const { propositions, alerte } = await chercherTenues(IDEES, [], idsStudio())
  if (alerte && propositions.length) annoncer(alerte)
  if (!propositions.length) annoncer('Aucune tenue complète possible avec ces pièces. Retire-en une ou agrandis ton dressing.')
  return propositions
})

export const noterStudio = () => occuper('Le styliste regarde ta tenue…', async () => {
  const items = idsStudio()
  const avis = await noterTenue(contexteStyliste(), items)
  if (items.join() === idsStudio().join()) changer({ avis })
})
