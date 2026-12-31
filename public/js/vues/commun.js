// Morceaux d'écran partagés.
import { COULEURS, OCCASIONS, lireDate } from '../moteur.js'
import { urlPhoto } from '../stock.js'

export const ORDRE = ['veste', 'maille', 'haut', 'piece', 'bas', 'chaussures', 'accessoire']
const ENTITES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ENTITES[c])
export const majuscule = t => t.charAt(0).toUpperCase() + t.slice(1)
export const jourLong = cle =>
  majuscule(lireDate(cle).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))
/** « Porter aujourd'hui », « demain », ou le jour de la semaine affiché. */
export const porterLe = e => `Porter ${['aujourd’hui', 'demain'][e.decalage] ?? esc(jourLong(e.date).split(' ')[0].toLowerCase())}`
export const options = (paires, choisi) => paires
  .map(([v, nom]) => `<option value="${esc(v)}"${String(v) === String(choisi) ? ' selected' : ''}>${esc(nom)}</option>`).join('')

export const image = v => (v.img
  ? `<img src="${esc(urlPhoto(v.img))}" alt="" draggable="false"${[v.decoupe, v.propre].includes(v.img) ? '' : ' class="pleine"'}>`
  : `<i class="sans-photo" style="background:${COULEURS[v.couleurs?.[0]] ?? '#8d9096'}"></i>`)

const TRACES = {
  tenue: '<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>',
  armoire: '<path d="M12 9V8c2 0 2.500-1.200 2.500-2.300a2.500 2.500 0 0 0-5 0M12 9l-8.500 6.500c-1 .8-.6 2.500.8 2.500h15.400c1.400 0 1.800-1.700.8-2.500z"/>',
  studio: '<path d="M4 4h7v9H4zM14 4h6v6h-6zM14 13h6v7h-6zM4 16h7v4H4z"/>',
  essayage: '<circle cx="12" cy="4.500" r="2.500"/><path d="M8 9h8l1.500 6h-3L14 21h-4l-.5-6h-3z"/>',
  achats: '<path d="M5 8h14l1 12H4zM9 8V7a3 3 0 0 1 6 0v1"/>',
  profil: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
  annuler: '<path d="M9 5 4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/>',
  retablir: '<path d="m15 5 5 5-5 5M20 10H10a5 5 0 0 0 0 10h3"/>',
  garder: '<path d="M6 3h12v18l-6-5-6 5z"/>',
  photo: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  coeur: '<path d="M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20z"/>',
  fermer: '<path d="m6 6 12 12M18 6 6 18"/>',
  envoyer: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  avant: '<path d="m9 5 7 7-7 7"/>', arriere: '<path d="m15 5-7 7 7 7"/>',
}
export const icone = nom => `<svg viewBox="0 0 24 24" aria-hidden="true">${TRACES[nom]}</svg>`

export const piecesDe = (ids, vetements) => ids.map(id => vetements.find(v => v.id === id)).filter(Boolean)
  .sort((a, b) => ORDRE.indexOf(a.cat) - ORDRE.indexOf(b.cat))

/** Les pièces d'une tenue, posées à plat. */
export const planche = (ids, vetements) => {
  const pieces = piecesDe(ids, vetements)
  return `<ul class="planche">${pieces.map(v =>
    `<li><button data-act="ouvrir" data-id="${esc(v.id)}" aria-label="${esc(v.nom)}">${image(v)}</button></li>`).join('')}</ul>
    ${pieces.length < ids.length ? '<p class="note">Une pièce de cette tenue n’est plus dans le dressing.</p>' : ''}`
}

/** Sur téléphone l'appareil photo d'abord ; sur ordinateur, les fichiers (à glisser aussi). */
export const boutonsPhoto = () => `<p class="actions"><button class="fort tactile" data-act="camera">${icone('photo')} Photographier</button>
     <button class="choisir" data-act="galerie">Choisir des photos</button></p>`

// Place de chaque pièce dans la silhouette : la dernière de la liste passe devant.
const PLANS = ['bas', 'chaussures', 'piece', 'haut', 'maille', 'veste', 'accessoire']
const DU_DESSUS = ['veste', 'maille', 'haut', 'piece']

/** La tenue assemblée : la couche visible au centre sur le bas, le reste rangé à côté. */
export const silhouette = (ids, vetements, cliquable = true) => {
  const pieces = piecesDe(ids, vetements)
  const dessus = DU_DESSUS.map(cat => pieces.find(v => v.cat === cat)).find(Boolean)
  const cote = pieces.filter(v => v !== dessus && !['bas', 'chaussures'].includes(v.cat))
  const place = v => (cote.includes(v) ? `cote c${cote.indexOf(v)}` : v === dessus && v.cat !== 'piece' ? 'dessus' : v.cat)
  const rangees = [...pieces].sort((a, b) => PLANS.indexOf(a.cat) - PLANS.indexOf(b.cat))
  const poser = v => (cliquable ? `<button class="pose ${place(v)}" data-act="ouvrir" data-id="${esc(v.id)}" aria-label="${esc(v.nom)}">${image(v)}</button>`
    : `<span class="pose ${place(v)}">${image(v)}</span>`)
  return `<${cliquable ? 'div' : 'span'} class="silhouette${cote.length ? ' avec-cote' : ''}">${rangees.map(poser).join('')}</${cliquable ? 'div' : 'span'}>
    ${cliquable && pieces.length < ids.length ? '<p class="note">Une pièce de cette tenue n’est plus dans le dressing.</p>' : ''}`
}

const NOM_MANQUE = { haut: 'un haut', bas: 'un bas', chaussures: 'des chaussures' }
export const listeManques = cats => cats.map(c => NOM_MANQUE[c]).join(', ').replace(/, ([^,]*)$/, ' et $1')

export const attente = e => (e.occupe ? `<p class="travail" data-k="travail" role="status">${esc(e.occupe)}</p>` : '')

export const pucesOccasion = e => `<div class="puces glisse" role="group" aria-label="Occasion" data-rangee="occasion">${Object.entries(OCCASIONS).map(([k, o]) =>
  `<button data-act="occasion" data-cle="${k}" aria-pressed="${e.plan.occasion === k}"${e.occupe ? ' disabled' : ''}>${o.nom}</button>`).join('')}</div>`

export const blocAvis = a => `<section class="avis"><div class="cadran" style="--part:${a.note * 10}%" role="img" aria-label="Note : ${a.note} sur 10"><b>${a.note}</b><small>sur 10</small></div>
  <div><h3>${esc(a.titre || 'Ta tenue')}</h3>
  ${a.pieces?.length ? `<p class="note">${esc(a.pieces.join(', '))}</p>` : ''}
  ${a.bien.length ? `<h4>Ce qui marche</h4><ul>${a.bien.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
  ${a.mieux.length ? `<h4>Pour aller plus loin</h4><ul>${a.mieux.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</div></section>`

/** Dessin d'accueil quand l'armoire est vide. */
export const PORTANT = `<svg class="portant" viewBox="0 0 420 190" aria-hidden="true">
  <path d="M20 26h380" stroke="var(--bois)" stroke-width="9" stroke-linecap="round"/>
  <g fill="none" stroke="var(--doux)" stroke-width="4" stroke-linecap="round"><path d="M95 58V44c0-6 8-6 8-14a8 8 0 0 0-15-3M210 58V44c0-6 8-6 8-14a8 8 0 0 0-15-3M325 58V44c0-6 8-6 8-14a8 8 0 0 0-15-3"/></g>
  <path d="M78 58h34l28 18-12 24-12-6v72H74V94l-12 6-12-24z" fill="#f5f6f8" stroke="#c9cdd6" stroke-width="2"/><path d="M78 58c4 12 30 12 34 0" fill="none" stroke="#c9cdd6" stroke-width="3"/>
  <path d="M176 58h68l10 120h-33l-11-78-11 78h-33z" fill="#4d6fa8"/><path d="M175 70h70M210 70v28" stroke="#30497a" stroke-width="3"/>
  <path d="M302 56h46l34 26-12 70-22-4 2 32h-50l2-32-22 4-12-70z" fill="#b98b5e"/><path d="M302 56l23 36 23-36M325 92v88" fill="none" stroke="#8b6138" stroke-width="4"/><circle cx="334" cy="112" r="3" fill="#5f401f"/><circle cx="334" cy="134" r="3" fill="#5f401f"/></svg>`
