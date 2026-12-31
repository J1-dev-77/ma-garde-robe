// Actions liées aux photos : ajout de vêtements, suppression, note d'un look porté.
import { cleDate, sansPiece } from './moteur.js'
import { noterPhoto } from './ia.js'
import { annoncer, changer, contexteStyliste, ecrire, etat, occuper, stock } from './etat.js'
import { preparerPhoto } from './images.js'
import { avancer, pieceNeuve } from './atelier.js'

const DUREE_ALERTE = 20000
const compter = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`

async function deposer(fichier, rang) {
  const { photo, detouree } = await preparerPhoto(fichier)
  const original = (await stock.deposerPhoto(photo)).id
  let decoupe = ''
  try {
    if (detouree) decoupe = (await stock.deposerPhoto(detouree)).id
    await stock.ajouter('vetements', { ...pieceNeuve(), img: decoupe || original, original, decoupe, ajoute: Date.now() + rang })
  } catch (erreur) {
    // Pas de photo stockée sans pièce associée.
    await Promise.allSettled([original, decoupe].filter(Boolean).map(id => stock.supprimerPhoto(id)))
    throw erreur
  }
}

let file = []
let enTrain = false

/** Range les photos l'une après l'autre, sans bloquer le reste du site. On peut en ajouter pendant ce temps. */
export async function ajouterPhotos(fichiers) {
  file = [...file, ...fichiers]
  changer({ envois: file.length })
  if (enTrain || !file.length) return
  enTrain = true
  let ajoutees = 0
  let ratees = []
  while (file.length) {
    const [fichier] = file
    try { await deposer(fichier, ajoutees); ajoutees += 1; if (etat.ia) avancer() } catch (erreur) { console.error('ajout', erreur); ratees = [...ratees, fichier] }
    file = file.slice(1)
    changer({ envois: file.length })
  }
  enTrain = false
  if (ratees.length) annoncer(messageRatees(ratees), DUREE_ALERTE)
  else annoncer(`${compter(ajoutees, 'photo ajoutée', 'photos ajoutées')}${etat.ia ? '. Les pièces rejoindront le dressing dès que leur image propre sera prête.' : ' au dressing.'}`)
}

function messageRatees(ratees) {
  const debut = compter(ratees.length, 'photo n’a pas pu être ajoutée', 'photos n’ont pas pu être ajoutées')
  const iphone = ratees.some(f => /hei[cf]/i.test(`${f.type} ${f.name}`))
  return `${debut} : ${iphone ? 'ce navigateur ne lit pas le format HEIC de l’iPhone. Ouvre le site dans Safari, ou prends la photo depuis ton téléphone.' : 'utilise du JPEG ou du PNG, et vérifie ta connexion.'}`
}

/** Les tenues à venir perdent les idées qui utilisaient cette pièce. Le journal, lui, reste tel quel. */
const retirerDesTenues = id => ecrire(Promise.all(etat.tenues
  .filter(t => t.date >= cleDate(new Date()) && !t.porteeLe && [t, ...(t.propositions ?? [])].some(p => p.items.includes(id)))
  .map(t => { const reste = sansPiece(t, id); return reste ? stock.modifier('tenues', t.id, reste) : stock.supprimer('tenues', t.id) })))

export async function supprimerVetement(v) {
  if (!v) return
  if (!(await ecrire(stock.supprimer('vetements', v.id)))) return
  if (etat.choix?.cartes.some(c => c.items.includes(v.id))) changer({ choix: null })
  await retirerDesTenues(v.id)
  // Plus aucune trace d'elle dans le Studio et l'Essayage.
  const sans = s => ({ ...s, pieces: s.pieces.filter(p => p.id !== v.id) })
  changer({
    studio: sans(etat.studio), passe: etat.passe.map(sans), futur: etat.futur.map(sans), choisie: etat.choisie === v.id ? '' : etat.choisie,
    essayage: { items: etat.essayage.items.filter(id => id !== v.id), confirmer: false },
  })
  const photos = [...new Set([v.img, v.original, v.decoupe, v.propre])].filter(Boolean)
  const resultats = await Promise.allSettled(photos.map(id => stock.supprimerPhoto(id)))
  if (resultats.some(r => r.status === 'rejected')) annoncer('Pièce supprimée, mais une photo n’a pas pu être effacée.')
}

/** La photo du look est envoyée à l'IA de Cloudflare puis oubliée : elle n'est jamais enregistrée. */
export const noterLook = fichier => occuper('Le styliste regarde ton look…', async () => {
  let photo
  try { photo = (await preparerPhoto(fichier, { fond: false })).photo } catch { throw { code: 'image_rejected' } }
  return { photo, avis: await noterPhoto(photo, contexteStyliste()) }
})
