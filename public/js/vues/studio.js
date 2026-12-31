// Écran « Studio » : la planche libre, et la fenêtre d'idées.
import { manques } from '../moteur.js'
import { attente, blocAvis, esc, icone, image, listeManques, planche, porterLe } from './commun.js'

export function vueStudio(e) {
  const s = e.studio
  const posees = s.pieces.map(p => e.vetements.find(v => v.id === p.id)).filter(Boolean)
  const vide = !posees.length
  const absentes = manques(posees.map(v => ({ ...v, dispo: true })))
  const choisie = e.vetements.find(v => v.id === e.choisie)
  return `<div class="tete"><h2>Studio</h2><div class="actions">
      <button class="rond" data-act="annuler" aria-label="Annuler"${e.passe.length ? '' : ' disabled'}>${icone('annuler')}</button>
      <button class="rond" data-act="retablir" aria-label="Rétablir"${e.futur.length ? '' : ' disabled'}>${icone('retablir')}</button>
      <button data-act="vider"${vide ? ' disabled' : ''}>Vider</button></div></div>
    ${attente(e)}
    <div class="atelier"><div>
      <div class="toile" id="toile">${s.pieces.map(p => {
        const v = e.vetements.find(x => x.id === p.id)
        return v ? `<button class="posee p-${v.cat}${p.id === e.choisie ? ' active' : ''}" data-k="s-${esc(p.id)}" data-piece="${esc(p.id)}" style="left:${p.x}%;top:${p.y}%" aria-label="${esc(v.nom)}, flèches pour déplacer">${image(v)}</button>` : ''
      }).join('')}${vide ? '<p>Pose tes pièces ici</p>' : ''}</div>
      ${choisie ? `<div class="outils"><b>${esc(choisie.nom)}</b><p class="actions"><button data-act="echanger">Remplacer</button><button data-act="devant">Mettre devant</button><button data-act="retirer">Retirer</button></p></div>`
    : `<p class="note">${vide ? 'Ajoute une première pièce, puis demande des idées autour d’elle.' : 'Fais glisser pour déplacer. Touche une pièce pour la remplacer ou la retirer.'}</p>`}
      ${!vide && absentes.length ? `<p class="manque"><span>Il manque ${listeManques(absentes)}</span>${absentes.map(c => `<button class="lien" data-act="ajouter-piece" data-cat="${c}">${{ haut: 'Choisir un haut', bas: 'Choisir un bas', chaussures: 'Choisir des chaussures' }[c]}</button>`).join('')}</p>` : ''}
      <p class="actions"><button class="fort" data-act="ajouter-piece">Ajouter une pièce</button>
        <button data-act="idees"${vide || e.occupe ? ' disabled' : ''}>Idées autour de ces pièces</button>
        ${e.ia ? `<button data-act="noter"${s.pieces.length < 2 || e.occupe ? ' disabled' : ''}>Noter ma tenue</button>` : ''}</p></div>
    <div class="colonne">${e.avis ? blocAvis(e.avis) : ''}
      <section class="bloc"><label for="titre-look">Nom de la tenue</label><input id="titre-look" maxlength="50" value="${esc(s.titre)}" placeholder="Vendredi décontracté">
        <p class="actions"><button class="fort" data-act="garder-studio"${vide ? ' disabled' : ''}>${e.looks.some(l => l.id === s.lookId) ? 'Mettre à jour' : 'Enregistrer'}</button>
        <button data-act="programmer-studio"${vide || absentes.length || e.occupe ? ' disabled' : ''}>${porterLe(e)}</button></p></section></div></div>`
}

export const fenetreIdees = (propositions, e) => `<div class="champs"><div class="titre"><h2 id="fiche-titre">Idées de tenues</h2><button data-act="fermer">Fermer</button></div>
  <ul class="carrousel">${propositions.map((p, i) => `<li class="carte"><div class="tete-carte"><span>${i + 1} sur ${propositions.length}</span></div>
    ${planche(p.items, e.vetements)}<h3>${esc(p.titre)}</h3><p>${esc(p.pourquoi)}</p>
    <p class="actions"><button class="fort" data-act="adopter" data-i="${i}">Utiliser cette tenue</button></p></li>`).join('')}</ul></div>`
