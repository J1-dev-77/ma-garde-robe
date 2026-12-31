// Écran du choix du soir : des cartes à garder ou écarter, puis des duels.
import { cleDe, etape } from '../duel.js'
import { attente, esc, icone, silhouette } from './commun.js'

const carte = (e, c, active) => `<article class="carte-jeu${active ? ' active' : ''}" data-k="carte-${esc(cleDe(c))}"${active ? '' : ' aria-hidden="true"'}>
  <div class="vue-carte">${silhouette(c.items, e.vetements, false)}</div><h3>${esc(c.titre)}</h3>
  <span class="tampon oui" aria-hidden="true">Oui</span><span class="tampon non" aria-hidden="true">Non</span></article>`

const tri = (e, { carte: c, suivante, numero, total }) => `<div class="pile">${suivante ? carte(e, suivante, false) : ''}${carte(e, c, true)}</div>
  <p class="cache" role="status">${esc(c.titre)}</p>
  <div class="reponses"><button class="rond grand non" data-act="jeu-non" aria-label="Non, pas celle-ci">${icone('fermer')}</button>
    <button class="rond" data-act="jeu-revenir" aria-label="Revenir en arrière"${numero === 1 ? ' disabled' : ''}>${icone('annuler')}</button>
    <button class="rond grand oui" data-act="jeu-oui" aria-label="Oui, je la garde">${icone('coeur')}</button></div>`

const rivale = (e, c) => `<button class="rivale" data-k="duel-${esc(cleDe(c))}" data-act="jeu-elire" data-cle="${esc(cleDe(c))}">${silhouette(c.items, e.vetements, false)}<b>${esc(c.titre)}</b></button>`

const duel = (e, { tenante, rivale: autre }) => `<div class="duel">${rivale(e, tenante)}<span class="vs" data-k="vs" aria-hidden="true">VS</span>${rivale(e, autre)}</div>
  <div class="reponses"><button data-act="jeu-revenir">Revenir en arrière</button></div>`

const VIDE = `<div class="vide"><h2>Aucune ne te plaît ?</h2><p>Je retiens ces refus et je cherche d’autres idées.</p>
  <p class="actions"><button class="fort" data-act="jeu-autres">Voir d’autres idées</button><button data-act="jeu-revenir">Revenir en arrière</button></p></div>`

const CONSIGNES = {
  tri: ({ numero, total }) => `Idée ${numero} sur ${total}. Droite : oui. Gauche : non.`,
  duel: ({ numero, total }) => `${total > 1 ? `Duel ${numero} sur ${total}. ` : ''}Touche celle que tu veux porter.`,
}

export function vueChoix(e, titre) {
  const ou = etape(e.choix)
  return `<div class="tete tete-jeu"><div><h2 id="jeu-titre" tabindex="-1">${titre}</h2><p role="status">${CONSIGNES[ou.type]?.(ou) ?? ''}</p></div><button data-act="jeu-quitter">Fermer</button></div>
    ${attente(e)}<div class="jeu" data-k="jeu-${ou.type}">${ou.type === 'tri' ? tri(e, ou) : ou.type === 'duel' ? duel(e, ou) : VIDE}</div>`
}
