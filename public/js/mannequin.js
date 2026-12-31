// Le mannequin : une fois ta tenue choisie, un bouton crée son image portée. Activé dans le profil, il se crée tout seul.
import { signature } from './moteur.js'
import { estChoisie } from './regles.js'
import { annoncer, changer, etat, lecture, stock } from './etat.js'
import { messageErreur } from './ia.js'
import { preparerPhoto } from './images.js'
import { creerImage } from './serveur.js'
import { consigne, dessinerReferences } from './planche.js'

const TAILLE_IMAGE = 1600
export const MAX_PAR_JOUR = 1 // une image automatique par journée

export const essaiDe = (essais, items) => essais.find(x => signature(x.items) === signature(items))

/** Une simple idée n'a pas droit à une image : elles sont peu nombreuses chaque jour. */
export const estValidee = tenue => estChoisie(tenue) || Boolean(tenue?.porteeLe)

/** La tenue à habiller maintenant, ou null. Fonction pure. */
export function aHabiller({ ia, profil, enPreparation, occupe, tenues, essais, date, mannequin }) {
  const tenue = tenues.find(t => t.id === date)
  const items = estValidee(tenue) ? tenue.items : null
  if (!ia || !profil.mannequin || occupe || !items?.length || mannequin.cours) return null
  if (enPreparation.some(v => ['attente', 'encours'].includes(v.rendu))) return null // les vêtements d'abord
  if (essaiDe(essais, items) || mannequin.echecs[signature(items)]) return null
  return essais.filter(x => x.jour === date).length < MAX_PAR_JOUR ? items : null
}

const noter = morceau => changer({ mannequin: { ...etat.mannequin, ...morceau } })

async function creer(items, jour) {
  const pieces = items.map(id => etat.vetements.find(v => v.id === id)).filter(Boolean)
  const recue = await creerImage(consigne(pieces), await dessinerReferences(pieces), { format: '3:4', usage: 'mannequin' })
  const { photo } = await preparerPhoto(recue, { fond: false, taille: TAILLE_IMAGE })
  const { id: img } = await stock.deposerPhoto(photo)
  const ancien = essaiDe(etat.essais, items)
  try {
    const donnees = { img, cree: Date.now(), ...(jour && { jour }) }
    await (ancien ? stock.modifier('essais', ancien.id, donnees) : stock.ajouter('essais', { items, ...donnees }))
  } catch (erreur) { await stock.supprimerPhoto(img).catch(() => {}); throw erreur }
  if (ancien) await stock.supprimerPhoto(ancien.img).catch(erreur => console.error('photo', ancien.img, erreur))
}

/** Habille le mannequin. Une seule image à la fois ; le site reste utilisable pendant ce temps. */
export async function habiller(items, jour = '') {
  if (!etat.ia || !items.length) return
  if (etat.mannequin.cours) { annoncer('Un mannequin est déjà en préparation. Réessaie dans un instant.'); return }
  const cle = signature(items)
  const { [cle]: _, ...echecs } = etat.mannequin.echecs
  noter({ cours: cle, echecs })
  try {
    await creer(items, jour)
    noter({ cours: '' })
  } catch (erreur) {
    console.error('mannequin', erreur)
    const message = erreur?.nom ? `La photo de « ${erreur.nom} » ne s’ouvre pas.` : messageErreur(erreur)
    noter({ cours: '', echecs: { ...etat.mannequin.echecs, [cle]: message } })
  }
}

export function mannequinDuJour() {
  const e = lecture()
  const items = stock && e.pret ? aHabiller(e) : null
  if (items) habiller(items, e.date)
}
