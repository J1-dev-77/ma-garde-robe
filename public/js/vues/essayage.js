// Écran « Essayage » : la tenue portée par un mannequin, sur une image créée par l'IA.
import { signature } from '../moteur.js'
import { essaiDe } from '../mannequin.js'
import { urlPhoto } from '../stock.js'
import { RAYONS } from './armoire.js'
import { ORDRE, PORTANT, attente, boutonsPhoto, esc, image, piecesDe, silhouette, porterLe } from './commun.js'

const rayon = (e, cat) => {
  const pieces = e.vetements.filter(v => v.cat === cat)
  return pieces.length ? `<div class="etagere" data-k="e-${cat}"><h4>${RAYONS[cat]}</h4><div class="cintres" data-rangee="${cat}">${pieces.map(v =>
    `<button data-k="c-${esc(v.id)}" data-act="enfiler" data-id="${esc(v.id)}" aria-pressed="${e.essayage.items.includes(v.id)}" aria-label="${esc(v.nom)}" title="${esc(v.nom)}"${v.dispo === false ? ' class="lave"' : ''}>${image(v)}</button>`).join('')}</div></div>` : ''
}

const noms = (items, e) => piecesDe(items, e.vetements).map(v => v.nom).join(', ')
const boutonsTenue = (e, off) => `<button data-act="programmer-essayage"${off}>${porterLe(e)}</button>
    <button data-act="garder-essayage"${off}>Enregistrer</button>`

const portee = (e, essai, off) => `<figure class="figure" data-k="mannequin"><img src="${esc(urlPhoto(essai.img))}" alt="Mannequin portant : ${esc(noms(essai.items, e))}"></figure>
  <p class="actions">${boutonsTenue(e, off)}
    ${e.ia && e.profil.mannequin ? `<button data-act="creer-portee"${e.mannequin.cours ? ' disabled' : ''}>Refaire l’image</button>` : ''}
    <button class="danger" data-act="retirer-image">${e.essayage.confirmer ? 'Confirmer la suppression' : 'Supprimer l’image'}</button></p>
  <p class="note">Image créée par une IA : les détails et la taille peuvent différer.</p>`

function aCreer(e, items, off) {
  const cle = signature(items)
  const enCours = e.mannequin.cours === cle
  const echec = e.mannequin.echecs[cle]
  return `<figure class="figure${enCours ? ' creation' : ''}" data-k="pieces">${silhouette(items, e.vetements)}
      ${enCours ? '<figcaption class="attente" role="status">Ton mannequin s’habille…</figcaption>' : echec ? `<figcaption>${esc(echec)}</figcaption>` : ''}</figure>
    <p class="actions">${e.ia && e.profil.mannequin ? `<button class="fort" data-act="creer-portee"${e.mannequin.cours ? ' disabled' : ''}>${echec ? 'Réessayer' : 'Voir sur le mannequin'}</button>` : ''}${boutonsTenue(e, off)}</p>
    ${e.profil.mannequin ? '' : '<p class="note">Le mannequin est en veille. Tu peux l’activer dans <a href="#profil">ton profil</a>.</p>'}`
}

const galerie = e => (e.essais.length ? `<section class="bloc essais"><h3>Déjà portées</h3><ul>${e.essais.map(x =>
  `<li data-k="x-${esc(x.id)}"><button data-act="revoir" data-id="${esc(x.id)}" aria-label="${esc(noms(x.items, e) || 'Tenue')}"><img src="${esc(urlPhoto(x.img))}" alt="" loading="lazy"></button></li>`).join('')}</ul></section>` : '')

export function vueEssayage(e) {
  if (!e.vetements.length) return `<div class="vide">${PORTANT}<h2>Rien à essayer pour l’instant</h2><p>Photographie tes pièces : tu pourras les voir portées par un mannequin.</p>${boutonsPhoto()}</div>`
  const { items } = e.essayage
  const essai = items.length ? essaiDe(e.essais, items) : null
  const scene = essai ? portee(e, essai, '') : piecesDe(items, e.vetements).length ? aCreer(e, items, '')
    : '<div class="figure invite" data-k="invite"><p>Touche des pièces pour composer une tenue</p></div>'
  return `<div class="tete"><h2>Essayage</h2><p class="actions">
      <button data-act="enfiler-jour">Tenue ${e.decalage ? 'de demain' : 'du jour'}</button>
      <button data-act="deshabiller"${items.length ? '' : ' disabled'}>Tout retirer</button></p></div>${attente(e)}
    <div class="cabine"><div class="scene">${scene}</div>
      <div class="colonne"><section class="bloc">${ORDRE.map(cat => rayon(e, cat)).join('')}</section>${galerie(e)}</div></div>`
}
