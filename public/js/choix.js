// Actions du choix du soir : ouvrir la partie, répondre, puis enregistrer la tenue gagnante.
import { commencer, departager, ecartees, etape, gardees, revenir, trancher } from './duel.js'
import { estChoisie } from './regles.js'
import { carteEnVol } from './glisser.js'
import { completerIdees, faireTenues } from './tenues.js'
import { annoncer, changer, ecrire, etat, lecture, stock } from './etat.js'

const tenueAffichee = () => { const { tenues, date } = lecture(); return tenues.find(t => t.id === date) }

let retour = 0 // où l'écran était avant d'ouvrir le jeu
const viser = selecteur => document.querySelector(selecteur)?.focus({ preventScroll: true }) // le clavier et le lecteur d'écran suivent

export async function ouvrirChoix() {
  if (etat.occupe) return
  if (!tenueAffichee()) await faireTenues()
  await completerIdees()
  const tenue = tenueAffichee()
  if (!tenue || tenue.porteeLe) return
  const propres = new Set(lecture().vetements.filter(v => v.dispo !== false).map(v => v.id))
  const jouables = tenue.propositions.filter(p => p.items.every(id => propres.has(id)))
  if (jouables.length < 2) { annoncer('Pas assez d’idées différentes pour jouer. Ajoute des pièces, ou remets celles du lavage.'); return }
  retour = scrollY
  changer({ choix: commencer(tenue.date, jouables) })
  scrollTo(0, 0)
  viser('#jeu-titre')
}

const ATTENTE_MAX = 30_000
const PAS = 200
/** Laisse finir la tâche en cours (météo, tenues) avant d'ouvrir la partie. */
async function attendreLibre() {
  for (let t = 0; etat.occupe && t < ATTENTE_MAX; t += PAS) await new Promise(ok => setTimeout(ok, PAS))
}

/** Depuis la notification : la tenue de demain. Si elle est déjà choisie, on la montre simplement. */
export async function choixDuSoir() {
  history.replaceState(null, '', '#tenue')
  // Le site dormait peut-être : les idées du soir ont été préparées sur le serveur entre-temps.
  try { await stock.recharger() } catch (erreur) { console.error('choix du soir', erreur) }
  await attendreLibre()
  changer({ decalage: 1, semaine: false })
  if (!estChoisie(tenueAffichee())) await ouvrirChoix()
}

const retenirEcartees = partie => ecrire(Promise.all(ecartees(partie).map(({ items }) =>
  stock.ajouter('refus', { items, date: partie.date, occasion: lecture().plan.occasion, cree: Date.now() }))))

async function enregistrer(partie, gagnante) {
  const propositions = gardees(partie)
  const ok = await ecrire(stock.modifier('tenues', partie.date, {
    propositions, choix: propositions.indexOf(gagnante), items: gagnante.items, choisieLe: Date.now(), semaine: null,
  }))
  if (!ok) return // la partie reste ouverte : on peut toucher à nouveau
  await retenirEcartees(partie)
  changer({ choix: null })
  scrollTo(0, 0)
  annoncer('C’est choisi. Ta tenue t’attend ici.')
}

const PAUSE_DUEL = 350 // ms : un double appui ne doit pas trancher le duel suivant, pas encore vu
let dernierDuel = 0
let ecriture = false
/** Une seule écriture à la fois : un double appui n'enregistre pas les refus deux fois. */
async function uneFois(action) {
  if (ecriture) return
  ecriture = true
  try { await action() } finally { ecriture = false }
}

async function jouer(partie) {
  if (!etat.choix || partie === etat.choix || ecriture) return
  const { type, gagnante } = etape(partie)
  if (type === 'fini') { await uneFois(() => enregistrer(partie, gagnante)); return }
  changer({ choix: partie })
}

export const repondre = garde => etat.choix && jouer(trancher(etat.choix, garde))
export function elire(cle) {
  if (!etat.choix || Date.now() - dernierDuel < PAUSE_DUEL) return undefined
  dernierDuel = Date.now()
  return jouer(departager(etat.choix, cle))
}
export const reprendreCoup = () => { if (etat.choix && !carteEnVol() && !ecriture) changer({ choix: revenir(etat.choix) }) }
export function quitterChoix() {
  changer({ choix: null })
  scrollTo(0, retour)
  viser('[data-act=jeu]')
}

/** Rien ne plaît : le site le retient et propose d'autres idées, puis la partie recommence. */
export const autresIdees = () => uneFois(async () => {
  const partie = etat.choix
  if (!partie || etat.occupe || !(await retenirEcartees(partie))) return
  changer({ choix: null })
  if (await faireTenues()) await ouvrirChoix()
})
