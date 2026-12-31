// Moteur de tenues : fonctions pures, sans page ni réseau (testées dans tests/moteur.test.mjs).

export const CATEGORIES = {
  haut: 'Haut', maille: 'Pull ou gilet', veste: 'Veste ou manteau', bas: 'Bas',
  piece: 'Robe ou combinaison', chaussures: 'Chaussures', accessoire: 'Accessoire',
}
export const COULEURS = {
  noir: '#1b1b1d', blanc: '#ffffff', gris: '#8d9096', beige: '#d9c4a0', marron: '#6d4630',
  marine: '#1f2d50', denim: '#5677a8', bleu: '#2f6fd0', vert: '#2f7d4b', kaki: '#6f7147',
  jaune: '#f0c530', orange: '#e87a2a', rouge: '#c8202f', bordeaux: '#6d1a2d', rose: '#ec9bb3', violet: '#7b4fa3',
}
export const SAISONS = ['Été', 'Mi-saison', 'Mi-saison', 'Hiver', 'Grand froid'] // selon la chaleur, de 1 à 5
export const STYLES = ['Détente', 'Décontracté', 'Soigné', 'Habillé', 'Cérémonie'] // selon la formalité, de 1 à 5
const MAX_TAGS = 8
export const OCCASIONS = {
  maison: { nom: 'Détente', formalite: 1 },
  quotidien: { nom: 'Quotidien', formalite: 2 },
  travail: { nom: 'Travail', formalite: 3 },
  sport: { nom: 'Sport', formalite: 1 },
  soiree: { nom: 'Soirée', formalite: 4 },
  ceremonie: { nom: 'Cérémonie', formalite: 5 },
}
const NEUTRES = new Set(['noir', 'blanc', 'gris', 'beige', 'marron', 'marine', 'denim', 'kaki'])
const CANDIDATS_PAR_CATEGORIE = 8
const SEUIL_PLUIE = 50
const SEUIL_VENT_FORT = 30
const TEMPERATURE_PAR_DEFAUT = 17
const TEMPERATURE_FROIDE = 9
const TEMPERATURE_SANS_COUCHE = 22
const SEUIL_ACCESSOIRE_CHAUD = 3
const TEMPERATURE_BONNET = 3 // en dessous, se couvrir la tête devient utile et pas seulement joli
const SEUIL_ACCESSOIRE = 0.45 // un accessoire doit apporter au moins ça, sinon la tenue s'en passe
const FORMALITE_SANS_CASQUETTE = 3
const REPETITION = 1.6 // ce que perd une tenue par pièce déjà montrée, à chaque fois qu'elle l'a été
const REPETITION_MAX = 3
const REPETITION_VESTE = 3 // la veste se voit en premier : dans une même série, on en change dès que la météo le permet
const JOURS_MONTRES = 7
const POIDS_CHALEUR = 1.3
const POIDS_RETOUR_CHALEUR = 0.4 // après « trop chaud » ou « pas assez chaud », la chaleur compte davantage
const PAIRE_REFUSEE = 2 // deux couleurs que tu as dit ne pas aimer ensemble
const JOURS_REPOS = { haut: 7, piece: 7, maille: 4, bas: 3 }

// --- Dates locales au format AAAA-MM-JJ ---
export const cleDate = d =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
export const lireDate = cle => {
  const [a, m, j] = cle.split('-').map(Number)
  return new Date(a, m - 1, j, 12)
}
export const ajouterJours = (cle, n) => {
  const d = lireDate(cle)
  return cleDate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12))
}
export const ecartJours = (a, b) => Math.round((lireDate(b) - lireDate(a)) / 86400000)

// --- Nettoyage des données venues de l'IA, du web ou des formulaires ---
const borner = (n, min, max, defaut) => {
  const x = n === null || n === undefined || n === '' ? NaN : Number(n)
  return Number.isFinite(x) ? Math.min(max, Math.max(min, Math.round(x))) : defaut
}
const texte = (t, max) => (typeof t === 'string' ? t.trim().slice(0, max) : '')

const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1)

/** Étiquettes libres (matière, coupe, marque…), depuis une liste ou un texte séparé par des virgules. */
export function normaliserTags(tags) {
  const liste = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : []
  return [...new Map(liste.map(t => majuscule(texte(t, 24))).filter(Boolean).map(t => [t.toLocaleLowerCase('fr'), t])).values()].slice(0, MAX_TAGS)
}

/** Toutes les étiquettes d'une pièce : ce qui la décrit d'abord, puis sa saison et son style. */
export const etiquettesDe = v => [...new Set([
  ...(v.tags ?? []), SAISONS[v.chaleur - 1], STYLES[v.formalite - 1],
  ...(v.motif ? ['À motif'] : []), ...(v.sport ? ['Sport'] : []), ...(v.pluie ? ['Pluie'] : []),
])]

export function normaliserVetement(x) {
  const brut = x ?? {}
  return {
    nom: texte(brut.nom, 60) || 'Vêtement',
    cat: Object.hasOwn(CATEGORIES, brut.cat) ? brut.cat : 'haut',
    couleurs: Array.isArray(brut.couleurs) ? brut.couleurs.filter(c => Object.hasOwn(COULEURS, c)).slice(0, 3) : [],
    chaleur: borner(brut.chaleur, 1, 5, 2),
    formalite: borner(brut.formalite, 1, 5, 2),
    pluie: brut.pluie === true,
    sport: brut.sport === true,
    motif: brut.motif === true,
    notes: texte(brut.notes, 200),
    tags: normaliserTags(brut.tags),
  }
}

export function normaliserMeteo(m) {
  const min = borner(m?.min, -1000, 1000, null)
  const max = borner(m?.max, -1000, 1000, null)
  if (min === null || max === null || Math.min(min, max) < -50 || Math.max(min, max) > 55) return null
  return {
    min: Math.min(min, max), max: Math.max(min, max),
    pluie: borner(m.pluie, 0, 100, 0), vent: borner(m.vent, 0, 200, 0), resume: texte(m.resume, 120),
  }
}

// --- Règles ---
export const signature = ids => [...ids].sort().join('+')

export function manques(vetements) {
  const cats = new Set(vetements.filter(v => v.dispo !== false).map(v => v.cat))
  const corps = cats.has('piece') ? [] : ['haut', 'bas'].filter(c => !cats.has(c))
  return [...corps, ...(cats.has('chaussures') ? [] : ['chaussures'])]
}

/** Température utile pour s'habiller. frilosite : -1 (j'ai vite chaud), 0, 1 (frileux). */
export function ressenti(meteo, frilosite = 0) {
  if (!meteo) return TEMPERATURE_PAR_DEFAUT
  const journee = (meteo.min + 2 * meteo.max) / 3
  return journee - (meteo.vent > SEUIL_VENT_FORT ? 2 : 0) - 3 * frilosite
}

/** Une tenue proposée par le site n'est portée que si tu l'as confirmé ; les autres entrées comptent telles quelles. */
export const estPortee = t => (t.propositions ? Boolean(t.porteeLe) : t.portee !== false)

export function dernierPort(id, historique, date) {
  const jours = historique
    .filter(t => estPortee(t) && t.date < date && t.items.includes(id))
    .map(t => ecartJours(t.date, date))
  return jours.length ? Math.min(...jours) : null
}

const chaleurVisee = t => (t >= 25 ? 1 : t >= 21 ? 2 : t >= 17 ? 3.5 : t >= 15 ? 4 : t >= TEMPERATURE_FROIDE ? 7 : 11)

function notePiece(v, { occasion, temperature, date, historique, soin = false, gouts, ecartStyle = 0 }) {
  const cible = Math.max(1, Math.min(5, (OCCASIONS[occasion]?.formalite ?? 2) + (soin ? 1 : 0) + ecartStyle))
  const repos = JOURS_REPOS[v.cat] ?? 0
  const port = repos ? dernierPort(v.id, historique, date) : null
  const fatigue = port !== null && port <= repos ? (3 * (repos + 1 - port)) / repos : 0
  const sport = occasion === 'sport' ? (v.sport ? 4 : -4) : v.sport ? -3 : 0
  const horsSaison = ['bas', 'chaussures'].includes(v.cat)
    && ((temperature >= 25 && v.chaleur >= 4) || (temperature < TEMPERATURE_FROIDE && v.chaleur <= 1))
  return (gouts?.get(v.id) ?? 0) + sport - (horsSaison ? 3 : 0) - 1.6 * Math.abs(v.formalite - cible) - fatigue
}

/** Les deux couleurs qui se voient d'abord : la couche du dessus et le bas. */
export function paireCouleurs(pieces) {
  const premiere = cats => cats.map(c => pieces.find(v => v.cat === c)).find(Boolean)?.couleurs[0]
  const [dessus, bas] = [premiere(['veste', 'maille', 'haut']), premiere(['bas'])]
  return dessus && bas ? `${dessus}+${bas}` : ''
}

function noteEnsemble(pieces, ids, { temperature, ecartChaleur = 0, pluie, refus, coeurs, deja = [], montrees = new Map(), vestesPrises = new Set(), accords, pairesRefusees = new Map() }) {
  const chaleur = pieces
    .filter(v => ['haut', 'maille', 'veste', 'piece'].includes(v.cat))
    .reduce((s, v) => s + v.chaleur, 0)
  const vives = new Set(pieces.flatMap(v => v.couleurs).filter(c => !NEUTRES.has(c)))
  const motifs = pieces.filter(v => v.motif).length
  const abri = pluie >= SEUIL_PLUIE ? pieces.filter(v => v.pluie).length * 2.5 : 0
  const presents = new Set(ids)
  const contient = liste => liste.some(tenue => tenue.length > 1 && tenue.every(id => presents.has(id)))
  const redites = pieces.reduce((s, v) => s + Math.min(REPETITION_MAX, montrees.get(v.id) ?? 0), 0)
  return abri + noteGout(ids, accords)
    - REPETITION * redites
    - (pairesRefusees.size ? PAIRE_REFUSEE * Math.min(2, pairesRefusees.get(paireCouleurs(pieces)) ?? 0) : 0)
    - (pieces.some(v => vestesPrises.has(v.id)) ? REPETITION_VESTE : 0)
    - (POIDS_CHALEUR + POIDS_RETOUR_CHALEUR * Math.abs(ecartChaleur)) * Math.abs(chaleur - chaleurVisee(temperature))
    - 1.5 * Math.max(0, vives.size - 1)
    - 2 * Math.max(0, motifs - 1)
    - (contient(refus) ? 6 : 0)
    - (deja.some(t => ids.filter(id => !t.includes(id)).length <= 1) ? 4 : 0) // presque la même qu'une idée déjà donnée
    + (contient(coeurs) ? 1.5 : 0)
}

/** L'accessoire qui améliore vraiment la tenue, ou aucun : il reste une option, jamais un réflexe. */
function accessoirePour(pieces, accessoires, { occasion, temperature, montrees = new Map(), gouts, voulues }) {
  const demande = accessoires.find(v => voulues?.has(v.id))
  if (demande) return demande
  const habillee = (OCCASIONS[occasion]?.formalite ?? 2) >= FORMALITE_SANS_CASQUETTE
  const couleurs = new Set(pieces.flatMap(v => v.couleurs))
  const moyenne = pieces.reduce((s, v) => s + v.formalite, 0) / pieces.length
  const noter = v => {
    const chaud = v.chaleur >= SEUIL_ACCESSOIRE_CHAUD
    const utile = chaud && temperature <= TEMPERATURE_BONNET
    if ((habillee && !utile) || (chaud && temperature >= TEMPERATURE_FROIDE)) return -Infinity
    const rappel = v.couleurs.some(c => couleurs.has(c))
    const jure = !rappel && v.couleurs.some(c => !NEUTRES.has(c))
    return (gouts?.get(v.id) ?? 0) + (utile ? 2 : 0.3) + (rappel ? 0.6 : 0) - (jure ? 1.5 : 0)
      - 0.5 * Math.abs(v.formalite - moyenne) - REPETITION * Math.min(REPETITION_MAX, montrees.get(v.id) ?? 0)
  }
  const [meilleur] = accessoires.map(v => ({ v, note: noter(v) })).sort((a, b) => b.note - a.note)
  return meilleur?.note >= SEUIL_ACCESSOIRE ? meilleur.v : undefined
}

/** Deux pièces de la même liste s'accordent d'autant mieux que tu les as déjà gardées ensemble. */
const POIDS_COEUR = 0.8
const POIDS_REFUS = -0.4
const GOUT_MAX = 3
export function accordsAppris(coeurs, refus) {
  const accords = new Map()
  const noter = (tenue, poids) => tenue.forEach(a => tenue.forEach(b => {
    if (a >= b) return
    if (!accords.has(a)) accords.set(a, new Map())
    accords.get(a).set(b, (accords.get(a).get(b) ?? 0) + poids)
  }))
  coeurs.forEach(t => noter(t, POIDS_COEUR))
  refus.forEach(t => noter(t, POIDS_REFUS))
  return accords
}
function noteGout(ids, accords) {
  if (!accords?.size) return 0
  let note = 0
  for (const a of ids) { const avec = accords.get(a); if (avec) for (const b of ids) note += avec.get(b) ?? 0 }
  return Math.max(-GOUT_MAX, Math.min(GOUT_MAX, note))
}

const produit = (...listes) => listes.reduce((acc, l) => acc.flatMap(a => l.map(x => [...a, x])), [[]])

/** Meilleure tenue pour le contexte, ou null si rien n'est possible. */
export function composer(vetements, contexte) {
  const { meteo, frilosite = 0, ecartChaleur = 0, exclues = [], refus = [], coeurs = [], historique = [] } = contexte
  const refusGout = contexte.refusGout ?? refus // les refus qui parlent vraiment de l'accord des pièces
  const temperature = ressenti(meteo, frilosite) + ecartChaleur
  const pluie = meteo?.pluie ?? 0
  const regles = { ...contexte, historique, temperature, refus, coeurs, pluie }
  const notes = new Map(vetements.map(v => [v.id, notePiece(v, regles)]))
  const meilleurs = cat => vetements
    .filter(v => v.cat === cat && v.dispo !== false)
    .sort((a, b) => notes.get(b.id) - notes.get(a.id))
    .slice(0, CANDIDATS_PAR_CATEGORIE)

  const doux = temperature >= TEMPERATURE_SANS_COUCHE
  const mailles = doux ? [null] : [null, ...meilleurs('maille')]
  const vestes = doux && pluie < SEUIL_PLUIE ? [null] : [null, ...meilleurs('veste')]
  const complements = produit(meilleurs('chaussures'), mailles, vestes)
  const corps = [...produit(meilleurs('haut'), meilleurs('bas')), ...meilleurs('piece').map(p => [p])]
  const accessoires = meilleurs('accessoire')
  const estAccessoire = new Set(vetements.filter(v => v.cat === 'accessoire').map(v => v.id))
  // Ajouter ou ôter un bonnet ne fait pas une nouvelle tenue.
  const tenueSeule = ids => ids.filter(id => !estAccessoire.has(id))
  const sansAccessoire = ids => signature(tenueSeule(ids))
  const sansAccessoires = { ...regles, accords: accordsAppris(coeurs.map(tenueSeule), refusGout.map(tenueSeule)), refus: refus.map(tenueSeule), coeurs: coeurs.map(tenueSeule), deja: (contexte.deja ?? []).map(tenueSeule) }
  const interdites = new Set(exclues.map(s => sansAccessoire(s.split('+'))))

  let meilleure = null
  for (const base of corps) for (const [chaussure, maille, veste] of complements) {
    const pieces = [...base, maille, veste, chaussure].filter(Boolean)
    // La moyenne évite de favoriser les tenues qui ont moins (ou plus) de pièces.
    const moyenne = pieces.reduce((s, v) => s + notes.get(v.id), 0) / pieces.length
    const ids = pieces.map(v => v.id)
    const note = 3 * moyenne + noteEnsemble(pieces, ids, sansAccessoires)
    if (meilleure && note <= meilleure.note) continue
    if (!interdites.has(sansAccessoire(ids))) meilleure = { ids, note, pieces }
  }
  if (!meilleure) return null
  const accessoire = accessoirePour(meilleure.pieces, accessoires, regles)
  return { ids: [...meilleure.ids, ...(accessoire ? [accessoire.id] : [])], note: meilleure.note }
}

/** Combien de fois chaque pièce a été montrée de plus que la moins montrée de sa catégorie : les oubliées passent devant. */
function compter(tenues, vetements) {
  const fois = tenues.flat().reduce((m, id) => m.set(id, (m.get(id) ?? 0) + 1), new Map())
  const moins = new Map()
  for (const v of vetements.filter(x => x.dispo !== false)) moins.set(v.cat, Math.min(moins.get(v.cat) ?? Infinity, fois.get(v.id) ?? 0))
  return new Map(vetements.map(v => [v.id, Math.max(0, (fois.get(v.id) ?? 0) - (moins.get(v.cat) ?? 0))]))
}

/** Les tenues proposées les jours d'avant. */
const montreesAvant = (historique, date) => historique
  .filter(t => t.date < date && ecartJours(t.date, date) <= JOURS_MONTRES)
  .flatMap(t => (t.propositions ?? []).map(p => p.items))

/** Jusqu'à n tenues variées, construites autour des pièces imposées s'il y en a. */
export function proposerTenues(vetements, contexte, n, autour = []) {
  const imposees = vetements.filter(v => autour.includes(v.id))
  const prises = new Set(imposees.filter(v => v.cat !== 'accessoire').map(v => v.cat))
  if (prises.has('piece')) ['haut', 'bas'].forEach(c => prises.add(c))
  else if (prises.has('haut') || prises.has('bas')) prises.add('piece')
  const choix = vetements.filter(v => autour.includes(v.id) || !prises.has(v.cat))
  const veille = ajouterJours(contexte.date, -1)

  let tenues = []
  let exclues = contexte.exclues ?? []
  const prevues = contexte.prevues ?? [] // tenues déjà choisies pour les jours voisins
  const recentes = [...prevues, ...montreesAvant(contexte.historique ?? [], contexte.date), ...exclues.map(s => s.split('+'))]
  const vestes = new Set(vetements.filter(v => v.cat === 'veste').map(v => v.id))
  for (let essai = 0; essai < n * 3 && tenues.length < n; essai++) {
    // Les tenues déjà trouvées comptent comme portées la veille : la suivante change de pièces.
    const historique = [...(contexte.historique ?? []), ...tenues.map(items => ({ date: veille, items }))]
    const trouvee = composer(choix, { ...contexte, historique, exclues, deja: tenues, montrees: compter([...recentes, ...tenues], choix), vestesPrises: new Set([...prevues, ...tenues].flat().filter(id => vestes.has(id))) })
    if (!trouvee) break
    exclues = [...exclues, signature(trouvee.ids)]
    const ids = validerTenue([...autour, ...trouvee.ids], choix)
    if (ids && autour.every(id => ids.includes(id)) && !tenues.some(t => signature(t) === signature(ids))) tenues = [...tenues, ids]
  }
  return tenues
}

// Une seule pièce par endroit du corps : une casquette OU un bonnet, mais une écharpe en plus reste possible.
const ENDROITS = [
  ['tete', /\b(casquettes?|bonnets?|chapeaux?|chapkas?|panamas?|kepis?|turbans?|capelines?|berets?|bobs?|cagoules?|bandeaux?|visieres?|cap|beanie)\b/],
  ['cou', /\b(echarpes?|foulards?|cravates?|cols? roules?|snoods?|cache-cou|noeuds? papillon)\b/],
  ['mains', /\b(gants?|moufles?|mitaines?)\b/],
  ['taille', /\b(ceintures?|bretelles?)\b/],
  ['sac', /\b(sacs?|sacoches?|banane|tote|pochettes?)\b/],
  ['yeux', /\b(lunettes?)\b/],
  ['poignet', /\b(montres?|bracelets?)\b/],
]
export const enClair = t => t.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe')
const MAX_ACCESSOIRES = 3

/** L'endroit du corps qu'une pièce occupe. Le nom compte avant les étiquettes. */
export function placeDe(v) {
  if (v.cat !== 'accessoire') return v.cat
  const trouver = texte => ENDROITS.find(([, m]) => m.test(enClair(texte)))?.[0]
  return trouver(v.nom ?? '') ?? trouver((v.tags ?? []).join(' ')) ?? 'accessoire'
}

/** Ajoute une pièce à un ensemble ; elle prend la place de celles qui ne peuvent pas être portées en même temps. */
export function avecPiece(pieces, v) {
  const seGenent = (a, b) => placeDe(a) === placeDe(b) || (a.cat === 'piece' && ['haut', 'bas'].includes(b.cat)) || (b.cat === 'piece' && ['haut', 'bas'].includes(a.cat))
  const gardees = pieces.filter(p => p.id !== v.id && !seGenent(p, v))
  const accessoires = gardees.filter(p => p.cat === 'accessoire')
  const enTrop = v.cat === 'accessoire' && accessoires.length >= MAX_ACCESSOIRES ? accessoires[0].id : ''
  return [...gardees.filter(p => p.id !== enTrop), v]
}

/** Une tenue prévue sans cette pièce : ses idées encore entières, ou null s'il n'en reste aucune. */
export function sansPiece(tenue, id) {
  const propositions = (tenue.propositions ?? []).filter(p => !p.items.includes(id))
  if (!propositions.length) return null
  const choix = Math.max(0, propositions.indexOf(tenue.propositions[tenue.choix ?? 0]))
  return { propositions, choix, items: propositions[choix].items, ...(tenue.items.includes(id) && { choisieLe: null }) }
}

/** Garde uniquement une tenue complète, faite de vêtements réels et disponibles. */
export function validerTenue(ids, vetements) {
  if (!Array.isArray(ids)) return null
  const parId = new Map(vetements.filter(v => v.dispo !== false).map(v => [v.id, v]))
  const pieces = [...new Set(ids)].map(id => parId.get(id)).filter(Boolean)
  const places = pieces.map(placeDe)
  const uniques = pieces.filter((v, i) => places.indexOf(places[i]) === i)
  const aRobe = uniques.some(v => v.cat === 'piece')
  const accessoires = uniques.filter(v => v.cat === 'accessoire').slice(0, MAX_ACCESSOIRES)
  const tenue = uniques.filter(v => (v.cat === 'accessoire' ? accessoires.includes(v) : !aRobe || !['haut', 'bas'].includes(v.cat)))
  return manques(tenue).length ? null : tenue.map(v => v.id)
}

/** « 5 à 12 °C », ou « 12 °C » quand une seule température est connue. */
export const plage = m => (m.min === m.max ? `${m.max} °C` : `${m.min} à ${m.max} °C`)

const FEMININS = /^(veste|chemise|surchemise|doudoune|parka|polaire|robe|jupe|combinaison|salopette|marinière|tunique|blouse|cape|gabardine)$/
const ACCORDS = { noir: 'noire', blanc: 'blanche', gris: 'grise', bleu: 'bleue', vert: 'verte', violet: 'violette' } // les autres ne changent pas
const accorderCouleur = (nom, couleur) => (FEMININS.test(nom) ? ACCORDS[couleur] ?? couleur : couleur)

/** « Pull écru et pantalon beige » : un nom parlant pour une tenue faite par les règles. */
export function nommerTenue(items, vetements) {
  const pieces = items.map(id => vetements.find(v => v.id === id)).filter(Boolean)
  const nom = cats => {
    const v = cats.map(cat => pieces.find(p => p.cat === cat)).find(Boolean)
    if (!v) return ''
    const mot = v.nom.split(' ')[0].toLocaleLowerCase('fr')
    return [mot, accorderCouleur(mot, v.couleurs[0])].filter(Boolean).join(' ')
  }
  return majuscule([nom(['veste', 'maille', 'piece', 'haut']), nom(['bas'])].filter(Boolean).join(' et ')) || 'Ma tenue'
}

/** Explication simple quand la tenue vient des règles et non de l'IA. */
export function expliquer(meteo, occasion) {
  const but = `Choisie pour : ${(OCCASIONS[occasion]?.nom ?? 'Quotidien').toLowerCase()}.`
  if (!meteo) return `${but} Sans météo, j’ai visé une température douce.`
  const pluie = meteo.pluie >= SEUIL_PLUIE ? ', avec un risque de pluie' : ''
  return `${but} Couches adaptées à une journée de ${plage(meteo)}${pluie}.`
}
