// Écran « Mes ajouts » du profil : où en est chaque photo ajoutée, de l'envoi à l'image propre.
import { CATEGORIES } from '../moteur.js'
import { estEnPause, heureRecharge } from '../quota.js'
import { esc, image } from './commun.js'

const DERNIERES = 9
const ETAPES = ['Photo reçue', 'Vêtement reconnu', 'Image propre']
const nombre = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`

/** Les pièces pas encore finies, dans l'ordre où elles passeront : à refaire d'abord, puis en cours, puis la file. */
const RANG = { echec: 0, encours: 1, attente: 2 }
export const ajoutsEnCours = vetements => vetements
  .filter(v => Object.hasOwn(RANG, v.rendu))
  .sort((a, b) => RANG[a.rendu] - RANG[b.rendu] || (a.ajoute ?? 0) - (b.ajoute ?? 0))

/** Combien d'étapes sont franchies, et ce qui se passe maintenant. */
export function avancement(v, { pause, maintenant = new Date() }) {
  const faites = v.aVerifier ? 1 : 2
  if (v.rendu === 'echec') return { faites, texte: `Raté : ${v.renduErreur || 'l’image n’a pas pu être créée.'}`, alerte: true }
  if (v.rendu === 'encours') return { faites, active: true, texte: v.aVerifier ? 'Reconnaissance du vêtement…' : 'Création de l’image propre…' }
  if (estEnPause(pause, maintenant)) return { faites, texte: `Reprend après ${heureRecharge(maintenant)}` }
  return { faites, texte: 'Dans la file, bientôt son tour' }
}

function piece(v, contexte) {
  const { faites, texte, active, alerte } = avancement(v, contexte)
  const nom = v.aVerifier ? 'Pièce à reconnaître' : v.nom
  return `<li class="ajout" data-k="a-${esc(v.id)}"><button class="photo${active ? ' creation' : ''}" data-act="ouvrir" data-id="${esc(v.id)}" aria-label="Ouvrir : ${esc(nom)}">${image(v)}</button>
    <div><b>${esc(nom)}</b><p class="${alerte ? 'souci' : 'note'}">${esc(texte)}</p>
      <ol class="etapes" aria-label="${faites} étape${faites > 1 ? 's' : ''} sur ${ETAPES.length}">${ETAPES.map((e, i) =>
        `<li class="${i < faites ? 'faite' : i === faites && active ? 'active' : ''}">${e}</li>`).join('')}</ol>
      ${active ? '' : `<p class="actions">${alerte ? `<button class="fort" data-act="refaire" data-id="${esc(v.id)}">Réessayer</button>` : ''}<button data-act="pivoter" data-id="${esc(v.id)}" aria-label="Pivoter la photo">Pivoter</button></p>`}</div></li>`
}

function resume(e, liste, maintenant) {
  if (!liste.length) return e.envois ? '' : '<p class="etat-ajouts"><b>Tout est prêt.</b> Aucune pièce en attente.</p>'
  const rates = liste.filter(v => v.rendu === 'echec').length
  const suite = liste.length - rates
  const phrases = [suite && `${nombre(suite, 'pièce', 'pièces')} à finir`, rates && `${nombre(rates, 'image ratée', 'images ratées')}`].filter(Boolean).join(', ')
  const pourquoi = !suite ? 'Touche « Réessayer » pour relancer.'
    : estEnPause(e.pause, maintenant) ? `L’IA gratuite est épuisée pour aujourd’hui. Elle se recharge à ${heureRecharge(maintenant)} : ouvre le site après, tes pièces se feront toutes seules.`
      : 'Garde le site ouvert : les pièces se font une par une et rejoignent le dressing.'
  return `<p class="etat-ajouts" role="status"><b>${phrases}.</b> ${pourquoi}</p>`
}

export function vueAjouts(e, maintenant = new Date()) {
  const tous = [...e.vetements, ...e.enPreparation]
  const liste = e.ia ? ajoutsEnCours(tous) : []
  const finies = tous.filter(v => v.propre && !liste.includes(v)).sort((a, b) => (b.renduLe ?? b.ajoute ?? 0) - (a.renduLe ?? a.ajoute ?? 0)).slice(0, DERNIERES)
  return `<div class="ajouts" data-k="ajouts">
    ${e.envois ? `<p class="travail" role="status">${nombre(e.envois, 'photo', 'photos')} en cours d’envoi. Garde la page ouverte.</p>` : ''}
    ${e.ia ? resume(e, liste, maintenant) : '<p class="etat-ajouts">L’IA n’est pas disponible : les photos sont gardées telles quelles.</p>'}
    ${liste.length ? `<ul class="liste-ajouts">${liste.map(v => piece(v, { pause: e.pause, maintenant })).join('')}</ul>` : ''}
    <p class="actions"><button class="fort tactile" data-act="camera">Photographier</button><button class="choisir" data-act="galerie">Choisir des photos</button></p>
    ${finies.length ? `<h3>Dernières pièces prêtes</h3><ul class="grille">${finies.map(v => `<li data-k="p-${esc(v.id)}"><button class="piece" data-act="ouvrir" data-id="${esc(v.id)}"><span class="photo">${image(v)}</span><b>${esc(v.nom)}</b><small>${esc(CATEGORIES[v.cat])}</small></button></li>`).join('')}</ul>` : ''}</div>`
}
