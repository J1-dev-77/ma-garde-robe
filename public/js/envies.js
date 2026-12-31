// Ce que tu demandes en toutes lettres (« avec ma casquette noire, sans pull ») et ce que tes choix disent de ton goût. Sans IA.
import { CATEGORIES, COULEURS } from './moteur.js'

const MAX_ENVIES = 6
const POIDS_PIECE = 12
const POIDS_COULEUR = 4
const POIDS_STYLE = 1.5
const POIDS_EVITER = -4
const DETERMINANT = "(?:(?:mon|ma|mes|le|la|les|ce|cette|ces|de|du|des|un|une)\\b|[ld]')"
const VERBE = '(?:(?:envie|besoin) (?:de |d\'))?(?:de )?(?:(?:re)?mettre |porter |prendre |utiliser |avoir |voir )?'
// « pas mon jean », « je ne veux pas porter de pull », « je ne veux plus de jean ». Sans « ne », « plus de » veut dire davantage.
const REFUS = `(?<!pourquoi )pas ${VERBE}${DETERMINANT}|n(?:e |')[a-z]+(?: [a-z]+)? plus ${VERBE}${DETERMINANT}`
const NEGATION = new RegExp(`\\b(?:${REFUS}|(?:sans|sauf|pas de|pas d'|jamais de|jamais d'|ni|aucune?|evite\\w*|surtout pas)\\b)`)
const FIN_NEGATION = /[,.;!?]|\b(?:mais|avec|plutot|je veux|je prefere)\b|\bet (?=une? |mon |ma |mes |des |le |la |les )/
const FIN_PRECISE = /[,.;!?]|\b(?:mais|avec|plutot|je veux|je prefere)\b|\bet (?=une? |des )/ // « sans mon jean et mon pull » refuse les deux
const PRECIS = /^\s*(?:mon|ma|mes|le|la|les)\b/
const NUANCEE = /\b(?:total|week|quand|trop)\b/ // « pas de total look noir » n'interdit pas le noir
const LIENS = new Set(['a', 'au', 'en', 'de', 'du', 'la', 'l', 'd'])
const IGNORES = new Set(['temps', 'pluie', 'chaud', 'froid', 'frais', 'beau', 'belle', 'jour', 'ville', 'travail', 'sport', 'soiree', 'maison', 'tenue', 'piece', 'style', 'couleur', 'look', 'ou', 'et', 'avec', 'pour', 'sans', 'mon', 'ma', 'mes', 'une', 'un', 'des', 'les', 'le', 'demain'])
const FORMES = { noire: 'noir', blanche: 'blanc', grise: 'gris', bleue: 'bleu', verte: 'vert', violette: 'violet', ecru: 'beige', creme: 'beige', sweat: 'pull', chaussure: 'chaussures', basket: 'baskets', jeans: 'jean' }

const simplifier = t => t.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'")
const racine = mot => { const m = FORMES[mot] ?? mot; const seul = m.length > 3 ? m.replace(/s$/, '') : m; return FORMES[seul] ?? seul }
const mots = t => simplifier(t).split(/[^a-z0-9]+/).filter(Boolean).map(racine)

/** Les mots qui désignent une pièce : son nom, ses étiquettes, sa catégorie, ses couleurs. */
const motsDe = v => new Set(mots([v.nom, ...(v.tags ?? []), CATEGORIES[v.cat], ...v.couleurs].join(' ')).filter(m => m.length > 2 && !IGNORES.has(m)))

/** « jean et pull bleu » → [[jean], [pull, bleu]] : une envie est une suite de mots connus du dressing. */
function groupes(texte, connus) {
  let liste = [[]]
  for (const mot of mots(texte)) {
    if (connus.has(mot)) liste = [...liste.slice(0, -1), [...liste.at(-1), mot]]
    else if (!LIENS.has(mot)) liste = [...liste, []]
  }
  return liste.filter(g => g.length).slice(0, MAX_ENVIES)
}

const estCouleur = mot => Object.hasOwn(COULEURS, mot) || mot === racine('gris')

/** Sépare une phrase en deux : ce qui est voulu, ce qui est refusé. */
function partager(texte) {
  let [reste, oui, non] = [simplifier(texte), '', '']
  for (let debut = reste.match(NEGATION); debut; debut = reste.match(NEGATION)) {
    oui += `${reste.slice(0, debut.index)} ; `
    reste = reste.slice(debut.index + debut[0].length)
    const precis = PRECIS.test(reste) || PRECIS.test(debut[0].split(' ').at(-1))
    const fin = reste.match(precis ? FIN_PRECISE : FIN_NEGATION)
    const morceau = fin ? reste.slice(0, fin.index) : reste
    non += ` ; ${morceau}`
    reste = fin ? reste.slice(fin.index) : ''
  }
  return { oui: oui + reste, non }
}

function chercher(texte, vetements) {
  const fiches = vetements.map(v => ({ v, connus: motsDe(v) }))
  const connus = new Set(fiches.flatMap(f => [...f.connus]))
  return texte.split(/[,.;!?]/).filter(t => !NUANCEE.test(t)).flatMap(t => groupes(t, connus)).map(groupe => {
    const toutes = fiches.filter(f => groupe.every(m => f.connus.has(m)))
    const larges = toutes.length ? toutes : fiches.filter(f => f.connus.has(groupe[0]))
    // « un jean » vise le jean, pas la veste en jean : le premier mot du nom dit ce qu'est la pièce.
    const exactes = larges.filter(f => mots(f.v.nom)[0] === groupe[0])
    const pieces = (exactes.length ? exactes : larges).map(f => f.v.id)
    return { pieces, couleur: groupe.every(estCouleur) }
  })
}

const ajouter = (gouts, ids, poids) => ids.reduce((m, id) => m.set(id, (m.get(id) ?? 0) + poids), new Map(gouts))

/**
 * @returns {{gouts: Map<string, number>, voulues: Set<string>, exclues: Set<string>}} le poids de chaque pièce,
 * celles demandées par leur nom, et celles à écarter aujourd'hui.
 */
export function lireEnvies({ note = '', style = '', eviter = '' }, vetements) {
  const { oui, non } = partager(note)
  const demandes = chercher(oui, vetements)
  const refus = chercher(non, vetements)
  const profil = partager(eviter)
  const evitees = chercher(`${profil.oui} ; ${profil.non}`, vetements).filter(g => !g.couleur)
  const poser = (gouts, liste, poids) => liste.reduce((m, g) => ajouter(m, g.pieces, typeof poids === 'function' ? poids(g) : poids), gouts)
  let gouts = poser(new Map(), demandes, g => (g.couleur ? POIDS_COULEUR : POIDS_PIECE))
  gouts = poser(gouts, chercher(partager(style).oui, vetements), POIDS_STYLE)
  gouts = poser(gouts, evitees, POIDS_EVITER)
  const voulues = new Set(demandes.filter(g => !g.couleur).flatMap(g => g.pieces))
  return { gouts, voulues, exclues: new Set(refus.flatMap(g => g.pieces).filter(id => !voulues.has(id))) }
}
