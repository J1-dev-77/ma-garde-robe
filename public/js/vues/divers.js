// Écrans « Achats » et « Profil », fiches météo et note du look.
import { OCCASIONS } from '../moteur.js'
import { ajoutsEnCours, vueAjouts } from './ajouts.js'
import { blocsProfil } from './suivi.js'
import { blocAvis, esc, image, jourLong, options } from './commun.js'

const HEURES = [17, 18, 19, 20, 21, 22, 23]
const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']
const MINIMUM_ACHATS = 5

export function vueAchats(e) {
  const liste = e.reglages.find(r => r.id === 'achats')?.idees ?? []
  const assez = e.vetements.length >= MINIMUM_ACHATS
  return `<div class="titre"><p>Peu d’achats, mais ceux qui débloquent le plus de tenues avec ce que tu as déjà.</p>
      ${e.ia && assez ? `<button class="fort" data-act="achats"${e.occupe ? ' disabled' : ''}>${liste.length ? 'Refaire l’analyse' : 'Analyser ma garde-robe'}</button>` : ''}</div>
    ${assez ? '' : `<p>Ajoute au moins ${MINIMUM_ACHATS} pièces pour lancer l’analyse.</p>`}${e.ia ? '' : '<p>L’analyse sera possible dès que l’IA sera disponible.</p>'}
    <ul class="achats">${liste.map(a => `<li><div><h3>${esc(a.nom)}</h3><p>${esc(a.pourquoi)}</p>
      <a class="bouton" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?tbm=shop&amp;q=${encodeURIComponent(a.nom)}">Voir des modèles</a></div>
      <div class="avec">${a.avec.map(id => e.vetements.find(v => v.id === id)).filter(Boolean).map(v =>
        `<button data-act="ouvrir" data-id="${esc(v.id)}" aria-label="Va avec : ${esc(v.nom)}">${image(v)}</button>`).join('')}</div></li>`).join('')}</ul>`
}

export function vueProfil(e) {
  const reste = e.ia ? ajoutsEnCours([...e.vetements, ...e.enPreparation]).length : 0
  const volets = [['reglages', 'Réglages'], ['ajouts', `Mes ajouts${reste ? ` <small>${reste}</small>` : ''}`]]
  return `<h2>Mon profil</h2><div class="bascule large volets" role="group" aria-label="Contenu">${volets.map(([k, n]) =>
    `<button data-act="volet" data-cle="${k}" aria-pressed="${e.volet === k}">${n}</button>`).join('')}</div>
    <div data-k="volet-${e.volet}">${e.volet === 'ajouts' ? vueAjouts(e) : vueReglages(e)}</div>`
}

function vueReglages(e) {
  const p = e.profil
  return `<p class="sous">Enregistré au fur et à mesure, et pris en compte dès les prochaines tenues.</p>
    <form id="profil" class="colonnes"><section class="bloc">
      <label for="g-ville">Ma ville</label><input id="g-ville" name="ville" maxlength="60" value="${esc(p.ville)}" placeholder="Ville, pays" autocomplete="off">
      <label for="g-frilosite">Je suis plutôt</label><select id="g-frilosite" name="frilosite">${options([[-1, 'Vite chaud'], [0, 'Entre les deux'], [1, 'Frileux']], p.frilosite)}</select>
      <label for="g-heure">Choisir ma tenue du lendemain à</label><select id="g-heure" name="heureSoir">${options(HEURES.map(h => [h, `${h} h`]), p.heureSoir)}</select>
      <label for="g-style">Mon style</label><textarea id="g-style" name="style" rows="3" maxlength="400" placeholder="Simple et décontracté, coupes amples, couleurs sobres…">${esc(p.style)}</textarea>
      <label for="g-eviter">Ce que je n’aime pas</label><textarea id="g-eviter" name="eviter" rows="3" maxlength="400" placeholder="Pas de total look noir, jamais de chemise le week-end…">${esc(p.eviter)}</textarea>
      <label class="case"><input type="checkbox" name="mannequin"${p.mannequin ? ' checked' : ''}> Créer le mannequin du jour (une image par jour, une fois les vêtements prêts)</label>
    </section><section class="bloc"><h3>Ma semaine type</h3><div class="semaine">${JOURS.map((j, i) =>
      `<label for="g-j${i}">${j}</label><select id="g-j${i}" name="j${i}">${options(Object.entries(OCCASIONS).map(([k, o]) => [k, o.nom]), p.semaine[i])}</select>`).join('')}</div></section></form>
    <div class="colonnes" id="blocs-profil">${blocsProfil(e)}</div>
    <p class="actions"><button data-act="sortir">Me déconnecter</button></p>`
}

export function ficheMeteo(m, date) {
  const champ = (nom, texte, min, max, valeur) => `<div><label for="m-${nom}">${texte}</label>
    <input id="m-${nom}" name="${nom}" type="number" min="${min}" max="${max}" required value="${valeur ?? ''}"></div>`
  return `<form method="dialog" data-meteo="${esc(date)}"><div class="champs"><h2 id="fiche-titre">Météo, ${esc(jourLong(date).toLowerCase())}</h2>
    <div class="deux">${champ('min', 'Minimum (°C)', -50, 55, m?.min)}${champ('max', 'Maximum (°C)', -50, 55, m?.max)}
    ${champ('pluie', 'Pluie (%)', 0, 100, m?.pluie ?? 0)}${champ('vent', 'Vent (km/h)', 0, 200, m?.vent ?? 10)}</div>
    <p class="actions"><button type="submit" class="fort">Enregistrer</button><button type="button" data-act="fermer">Annuler</button></p></div></form>`
}

export const ficheLook = (url, avis) => `<div class="fiche-look"><img src="${esc(url)}" alt="Ton look">
  <div class="champs"><h2 id="fiche-titre">L’avis du styliste</h2>${blocAvis(avis)}<p class="actions"><button data-act="look">Reprendre une photo</button><button data-act="fermer">Fermer</button></p></div></div>`

