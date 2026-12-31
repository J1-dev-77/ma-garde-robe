// Comprend une demande écrite ou dictée : « demain il fait 12 degrés, je veux être beau au travail ». Règles simples, sans IA.
const OCCASIONS = [
  ['ceremonie', /\b(mariage|bapteme|ceremonie|enterrement|gala)\b/],
  ['sport', /\b(sport|courir|footing|gym|salle de sport|muscu\w*|entrainement|randonnee)\b/],
  ['soiree', /\b(soiree|restaurant|resto|diner|date|rendez-vous galant|bar|fete|anniversaire)\b/],
  ['travail', /\b(travail\w*|boulot|taf|bureau|reunion|entretien|client\w*)\b/],
  ['maison', /\b(maison|canape|detente|teletravail|cocooning|chiller?)\b/],
  ['quotidien', /\b(quotidien|tous les jours|courses|balade|promenade|ville|rue)\b/],
]
const SOIGNE = /\b(beau|belle|elegant\w*|classe|chic|bien habille\w*|sape\w*|stylee?|impressionner|soigne\w*|etre (?:tres |trop |bien )?frais|etre (?:tres |trop |bien )?fraiche)\b/
const TEMPS_BEAU = /\b(?:il (?:fait|fera|va faire)|temps)\b[^,.;]*?\b(?:beau|soleil|ensoleille)\b|\b(?:grand soleil|beau temps)\b/g // « il fait beau » parle du ciel, pas de la tenue
const NOMBRE = '((?<!\\d\\s?)-?\\d{1,2})'
const UNITE = '(?:°\\s*c?|degres?|deg)'
const ENTRE = new RegExp(`entre\\s+${NOMBRE}\\s*${UNITE}?\\s*et\\s+${NOMBRE}\\s*${UNITE}|${NOMBRE}\\s*${UNITE}?\\s*a\\s+${NOMBRE}\\s*${UNITE}`)
const TIRET = new RegExp(`(\\d{1,2})\\s*-\\s*(\\d{1,2})\\s*${UNITE}`)
const SIMPLE = new RegExp(`${NOMBRE}\\s*${UNITE}`)
const FAIT = new RegExp(`(?:il (?:fait|fera|va faire)|temperature (?:de|est de)?)\\s*(?:environ\\s+)?${NOMBRE}\\b`)
const CONTEXTE_METEO = /\b(?:il (?:fait|fera|va faire)|temps|meteo|dehors)\b[^,.;]*/
const RESSENTIS = [[/\bpas (?:tres |trop |si |vraiment )?(froid|frais)\b/, 18], [/\bpas (?:tres |trop |si |vraiment )?chaud\b/, 12], [/\b(tres froid|glacial|gele)\b/, 0], [/\b(froid|frais)\b/, 8], [/\b(canicule|tres chaud)\b/, 32], [/\b(chaud)\b/, 26], [/\b(doux)\b/, 17]]
const SANS_PLUIE = /\b(?:pas|sans|aucune?|jamais|ni) (?:de |d'|la |trop de )?(?:pluie|pleuvoir|averses?|orages?|neige)\b|\bpleu(?:t|vra) pas\b|(?<!\ba )\bsec\b/
const PLUIE = /\b(pluie|pleut|pleuvoir|pleuvra|averses?|orages?|neige)\b/
const PLUIE_PROBABLE = 80

const simplifier = t => t.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").replace(/\bmoins (\d)/g, '-$1')
  .replace(/-?\d+[,.]\d+(?=\s*(?:°|deg|et |a ))/g, n => String(Math.round(Number(n.replace(',', '.'))))) // « 12,5 degrés »

function temperature(t) {
  const entre = t.match(ENTRE) ?? t.match(TIRET)
  if (entre) { const [a, b] = entre.slice(1).filter(n => n !== undefined).map(Number); return { min: Math.min(a, b), max: Math.max(a, b) } }
  const seule = t.match(SIMPLE) ?? t.match(FAIT)
  if (seule) return { min: Number(seule[1]), max: Number(seule[1]) }
  const temps = t.match(CONTEXTE_METEO)?.[0] ?? '' // « un pull chaud » ne parle pas de la météo
  const ressenti = RESSENTIS.find(([mot]) => mot.test(temps))
  return ressenti ? { min: ressenti[1], max: ressenti[1] } : null
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const SANS_TRAVAIL = /\b(?:ne |n')?(?:travaille|bosse) pas\b|\bpas (?:de |au |a la )?(?:travail|boulot|taf|bureau|reunion)\b/g // « je ne travaille pas demain »

function decalageDit(t, jourSemaine) {
  if (/\bapres[- ]demain\b/.test(t)) return 2
  if (/\bdemain\b/.test(t)) return 1
  if (/\b(aujourd'hui|ce soir|ce matin|maintenant|tout a l'heure)\b/.test(t)) return 0
  const dit = JOURS.findIndex(j => new RegExp(`\\b${j}\\b`).test(t))
  return dit < 0 ? undefined : (dit - jourSemaine + 7) % 7
}

/** @returns {{occasion?: string, soin: boolean, decalage?: number, temperature: {min:number,max:number}|null, pluie: number|null}} */
export function comprendre(texte, jourSemaine = new Date().getDay()) {
  const t = simplifier(texte)
  const affirme = t.replace(SANS_TRAVAIL, ' ')
  const occasion = OCCASIONS.find(([, mots]) => mots.test(affirme))?.[0]
  const decalage = decalageDit(t, jourSemaine)
  return {
    ...(occasion && { occasion }), ...(decalage !== undefined && { decalage }),
    soin: SOIGNE.test(t.replace(TEMPS_BEAU, ' ')), temperature: temperature(t),
    pluie: SANS_PLUIE.test(t) ? 0 : PLUIE.test(t) ? PLUIE_PROBABLE : t.search(TEMPS_BEAU) >= 0 ? 0 : null,
  }
}

const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15 }
const MOT_LIEU = "\\p{Lu}[\\p{L}'’-]*"
const LIEU = `(?:à|a|au|aux|en)\\s+((?:(?:La|Le|Les)\\s+)?${MOT_LIEU}(?:\\s+(?:(?:de|du|la|le|les|sur|en)\\s+)*${MOT_LIEU})*)`
const DUREE_DITE = `(?:(\\d{1,2}|${Object.keys(NOMBRES).join('|')})\\s+(jours?|semaines?|nuits?)|(week-?\\s?end))`
const VOYAGE = new RegExp(`${DUREE_DITE}\\s+${LIEU}`, 'u')
const VOYAGE_INVERSE = new RegExp(`(?<!\\p{L})${LIEU}\\s+(?:(?:pour|pendant)\\s+)?${DUREE_DITE}`, 'u') // « à Rome pour 3 jours »
const DEPART_DANS = new RegExp(`\\bdans (\\d{1,2}|${Object.keys(NOMBRES).join('|')}) (jour|semaine)s?\\b`)
const PASSE = /\bil y a (?:\d+|[a-z]+) (?:jours?|semaines?|mois|ans?)\b/
const INFINITIF = /^(?!(?:alger|tanger|quimper|auxerre|nanterre|angers)\b)[a-z]+(?:er|ir|re)\b|^rien\b/ // « 2 jours à dormir »
// Au clavier, une ville s'écrit souvent sans majuscule : on l'accepte après « à », en fin de phrase.
const VOYAGE_MINUSCULE = new RegExp(`${DUREE_DITE}\\s+(?:à|a)\\s+((?:(?:la|le|les)\\s+)?[\\p{L}'’-]{3,}(?:\\s+[\\p{L}'’-]+){0,2}?)(?:\\s+(?:après-demain|demain|aujourd['’]hui|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche))?\\s*[.!]?$`, 'u')
const LIEUX_COMMUNS = /^(?:(?:la|le|les|l') ?)?(?:maison|bureau|travail|mer|montagne|campagne|plage|neige|ferme|hopital|hotel|boulot|ecole|noel|paques)\b/
export const MAX_JOURS_VOYAGE = 15

/** Destination et durée, dans l'ordre où la phrase les donne. */
function lireSejour(texte) {
  const phrase = texte.replace(/^\p{Lu}/u, c => c.toLocaleLowerCase('fr'))
  const direct = phrase.match(VOYAGE)
  if (direct) return direct.slice(1)
  const inverse = phrase.match(VOYAGE_INVERSE)
  if (inverse && !inverse[4]) return [...inverse.slice(2), inverse[1]]
  const minuscule = texte.toLocaleLowerCase('fr').match(VOYAGE_MINUSCULE)
  return minuscule && !INFINITIF.test(simplifier(minuscule[4])) ? minuscule.slice(1) : null
}

/** « je pars dans 2 jours à Paris » : deux jours d'attente, pas deux jours sur place. */
function lireDepart(texte) {
  const dit = simplifier(texte).match(DEPART_DANS)
  if (!dit) return { dans: undefined, reste: texte }
  const n = Number(dit[1]) || NOMBRES[dit[1]] || 0
  return { dans: dit[2] === 'semaine' ? n * 7 : n, reste: texte.replace(new RegExp(`dans\\s+${dit[1]}\\s+${dit[2]}s?\\s*`, 'i'), '') }
}

/** « 4 jours à Lisbonne » → destination, durée et départ (dans combien de jours). Rien si la phrase ne parle pas d'un voyage. */
export function comprendreVoyage(texte, jourSemaine = new Date().getDay()) {
  if (PASSE.test(simplifier(texte))) return null
  const { dans, reste } = lireDepart(texte)
  const sejour = lireSejour(reste)
  if (!sejour || LIEUX_COMMUNS.test(simplifier(sejour[3]))) return null
  const [nombre, unite = '', weekend, destination] = sejour
  const n = Number(nombre) || NOMBRES[nombre]
  if (!weekend && !n) return null // « 0 jour »
  const duree = weekend ? 2 : unite.startsWith('semaine') ? n * 7 : unite.startsWith('nuit') ? n + 1 : n
  const samedi = (6 - jourSemaine + 7) % 7 || 7
  return {
    destination: destination.replace(/^\p{Ll}/u, c => c.toLocaleUpperCase('fr')), duree: Math.max(1, Math.min(MAX_JOURS_VOYAGE, duree)),
    dans: dans ?? comprendre(reste, jourSemaine).decalage ?? (weekend ? samedi : 1),
  }
}
