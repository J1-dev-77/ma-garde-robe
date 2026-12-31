// Écran « Dressing » : pièces rangées par catégorie avec leurs étiquettes, tenues, journal, achats. Et la fiche d'une pièce.
import { CATEGORIES, COULEURS, OCCASIONS, STYLES, dernierPort, estPortee, etiquettesDe, enClair } from '../moteur.js'
import { piecesOubliees } from '../port.js'
import { vueAchats } from './divers.js'
import { PORTANT, attente, boutonsPhoto, esc, image, jourLong, majuscule, options, planche, silhouette, porterLe } from './commun.js'

export const RAYONS = { veste: 'Vestes et manteaux', maille: 'Pulls et gilets', haut: 'Hauts', piece: 'Robes et combinaisons', bas: 'Bas', chaussures: 'Chaussures', accessoire: 'Accessoires' }
const COURTS = { veste: 'Vestes', maille: 'Pulls', haut: 'Hauts', piece: 'Robes', bas: 'Bas', chaussures: 'Chaussures', accessoire: 'Accessoires' }
const CHALEURS = ['Très léger', 'Léger', 'Mi-saison', 'Chaud', 'Grand froid']
const ETIQUETTES_VISIBLES = 2
const MAX_FILTRES = 10

const statut = (v, ia) => (ia && v.rendu === 'encours' ? 'Image en création…' : ia && v.rendu === 'attente' ? 'En attente' : v.rendu === 'echec' ? 'Image à refaire' : v.aVerifier ? 'À compléter' : v.dispo === false ? 'Au lavage' : '')
const vignette = (v, act, ia) => {
  const etat = statut(v, ia)
  return `<li data-k="v-${esc(v.id)}"><button class="piece" data-act="${act}" data-id="${esc(v.id)}">
  <span class="photo${ia && v.rendu === 'encours' ? ' creation' : ''}${v.dispo === false ? ' lave' : ''}">${image(v)}</span><b>${esc(v.nom)}</b>
  ${etat ? `<small class="statut">${etat}</small>` : `<small>${esc(etiquettesDe(v).slice(0, ETIQUETTES_VISIBLES).join(', '))}</small>`}</button></li>`
}

export function filtrer(e) {
  const mots = enClair(e.recherche).split(/\s+/).filter(Boolean)
  return e.vetements
    .filter(v => !e.filtre || (e.filtre === 'lavage' ? v.dispo === false : v.cat === e.filtre))
    .filter(v => e.etiquettes.every(t => etiquettesDe(v).includes(t)))
    .filter(v => { const fiche = enClair(`${v.nom} ${v.couleurs.join(' ')} ${v.notes} ${etiquettesDe(v).join(' ')} ${CATEGORIES[v.cat]}`); return mots.every(m => fiche.includes(m)) })
    .sort((a, b) => (b.ajoute ?? 0) - (a.ajoute ?? 0))
}

/** Étiquettes utiles au tri : celles portées par une partie des pièces de la catégorie, les plus fréquentes d'abord. */
function etiquettesUtiles(e) {
  const base = e.vetements.filter(v => !e.filtre || v.cat === e.filtre)
  const nombre = new Map()
  for (const t of base.flatMap(etiquettesDe)) nombre.set(t, (nombre.get(t) ?? 0) + 1)
  const triees = [...nombre].filter(([, n]) => n < base.length && (e.filtre || n > 1)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([t]) => t).slice(0, MAX_FILTRES)
  return [...new Set([...e.etiquettes, ...triees])]
}

/** Les photos brutes n'apparaissent pas au milieu des pièces propres : une ligne dit où elles en sont. */
function preparation({ enPreparation }) {
  const ratees = enPreparation.filter(v => v.rendu === 'echec').length
  const suite = enPreparation.length - ratees
  const morceaux = [suite && `${suite} pièce${suite > 1 ? 's' : ''} en préparation`, ratees && `${ratees} à refaire`].filter(Boolean)
  return morceaux.length ? `<p class="preparation" data-k="preparation" role="status"><span>${morceaux.join(', ')}</span><button class="lien" data-act="preparation">Suivre</button></p>` : ''
}

function pieces(e) {
  if (!e.vetements.length && e.enPreparation.length) return '<div class="vide"><h2>Tes pièces se préparent</h2><p>Elles apparaîtront ici une par une, dès que leur image propre sera prête.</p></div>'
  if (!e.vetements.length) return `<div class="vide">${PORTANT}<h2>Ton dressing est vide</h2>
    <p>Photographie une pièce à la fois. Chacune est reconnue, rangée et refaite en image propre.</p>${boutonsPhoto()}</div>`
  const liste = filtrer(e)
  const auLavage = e.vetements.filter(v => v.dispo === false).length
  const rayons = Object.entries(RAYONS).map(([cat, nom]) => [cat, nom, liste.filter(v => v.cat === cat)]).filter(([, , l]) => l.length)
  return `<input type="search" id="recherche" value="${esc(e.recherche)}" placeholder="Pièce, couleur, étiquette" aria-label="Chercher">
    <div class="puces glisse petites" role="group" aria-label="Affiner" data-rangee="tags">${auLavage || e.filtre === 'lavage' ? `<button data-act="filtre" data-cle="lavage" aria-pressed="${e.filtre === 'lavage'}">Au lavage <small>${auLavage}</small></button>` : ''}${etiquettesUtiles(e).map(t =>
      `<button data-act="etiquette" data-cle="${esc(t)}" aria-pressed="${e.etiquettes.includes(t)}">${esc(t)}</button>`).join('')}</div>
    ${e.filtre === 'lavage' && auLavage ? '<p class="actions"><button class="fort" data-act="tout-propre">Tout est propre</button></p>' : ''}
    ${rayons.length ? `<div class="filtres" data-k="sommaire"><div class="sommaire glisse" role="group" aria-label="Aller à une catégorie" data-rangee="cat">${rayons.map(([cat, , l]) =>
      `<button data-k="s-${cat}" data-act="rayon" data-cle="${cat}">${COURTS[cat]} <small>${l.length}</small></button>`).join('')}</div></div>` : ''}
    <div class="rayons">${rayons.map(([cat, nom, l]) => `<section class="rayon" id="rayon-${cat}" data-cat="${cat}"><h3>${nom} <small>${l.length} pièce${l.length > 1 ? 's' : ''}</small></h3><ul class="grille">${l.map(v => vignette(v, 'ouvrir', e.ia)).join('')}</ul></section>`).join('')}</div>
    ${liste.length ? '' : '<div class="vide"><h2>Aucune pièce ne correspond</h2><p class="actions"><button data-act="tout-afficher">Tout afficher</button></p></div>'}`
}

const looks = e => (e.looks.length ? `<ul class="looks">${e.looks.map(l => `<li class="carte" data-k="k-${esc(l.id)}">${silhouette(l.items, e.vetements)}
    <h3>${esc(l.titre || 'Ma tenue')}</h3><small>${esc(OCCASIONS[l.occasion]?.nom ?? '')}</small>
    <p class="actions"><button class="fort" data-act="programmer" data-id="${esc(l.id)}"${e.occupe ? ' disabled' : ''}>${porterLe(e)}</button>
    <button data-act="retoucher-look" data-id="${esc(l.id)}">Modifier</button><button data-act="oublier" data-id="${esc(l.id)}">Retirer</button></p></li>`).join('')}</ul>`
  : '<div class="vide"><h2>Aucune tenue enregistrée</h2><p>Garde une tenue proposée avec le marque-page, ou compose la tienne dans le <a href="#studio">Studio</a>.</p></div>')

function journal(e) {
  const passees = e.tenues.filter(t => t.date <= e.aujourdhui)
  if (!passees.length) return '<div class="vide"><h2>Le journal commence demain</h2><p>Tes tenues passées apparaîtront ici. Le styliste s’en sert pour ne pas te reproposer la même chose.</p></div>'
  const oubliees = piecesOubliees(e)
  return `${oubliees.length ? `<section class="rayon"><h3>À ressortir <small>${oubliees.length} pièce${oubliees.length > 1 ? 's' : ''}</small></h3><p>Pas portées depuis un mois. Touche une pièce pour recevoir des tenues avec.</p>
    <ul class="grille">${oubliees.map(v => vignette(v, 'ouvrir', e.ia)).join('')}</ul></section>` : ''}<ul class="looks">${passees.map(t => `<li class="carte" data-k="j-${esc(t.id)}"><h3>${esc(jourLong(t.date))}</h3><small>${esc(OCCASIONS[t.occasion]?.nom ?? '')}</small>
    <div${estPortee(t) ? '' : ' class="lave"'}>${planche(t.items, e.vetements)}</div>
    <p class="actions"><button data-act="portee" data-id="${esc(t.id)}" aria-pressed="${estPortee(t)}">${estPortee(t) ? 'Portée' : 'Pas portée'}</button></p></li>`).join('')}</ul>`
}

export function vueArmoire(e) {
  const onglets = [['pieces', 'Pièces'], ['tenues', 'Tenues'], ['journal', 'Journal'], ['achats', 'Achats']]
  return `<div class="tete"><div><h2>Dressing</h2><p>${e.vetements.length} pièce${e.vetements.length > 1 ? 's' : ''}</p></div>${e.vetements.length ? '<button class="choisir" data-act="galerie">Choisir des photos</button>' : ''}</div>
    ${e.envois ? `<p class="travail" role="status">${e.envois} photo${e.envois > 1 ? 's' : ''} en cours d’ajout…</p>` : ''}${preparation(e)}${attente(e)}
    <div class="bascule large" role="group" aria-label="Contenu">${onglets.map(([k, n]) =>
      `<button data-act="onglet" data-cle="${k}" aria-pressed="${e.onglet === k}">${n}</button>`).join('')}</div>
    <div data-k="o-${e.onglet}">${{ pieces, tenues: looks, journal, achats: vueAchats }[e.onglet](e)}</div>`
}

/** Fenêtre pour choisir une pièce dans le Studio. */
export function choixPiece(vetements, titre) {
  const rayons = Object.entries(RAYONS).map(([cat, nom]) => [nom, vetements.filter(v => v.cat === cat)]).filter(([, l]) => l.length)
  return `<div class="champs"><div class="titre"><h2 id="fiche-titre">${esc(titre)}</h2><button data-act="fermer">Fermer</button></div>
    ${rayons.map(([nom, l]) => `<h3>${nom}</h3><ul class="grille">${l.map(v => vignette(v, 'prendre', false)).join('')}</ul>`).join('') || '<p>Aucune autre pièce disponible.</p>'}</div>`
}

const choixImage = v => {
  const choix = [[v.propre, 'Image propre'], [v.decoupe, 'Photo sans fond'], [v.original, 'Photo d’origine']].filter(([id]) => id)
  return choix.length > 1 ? `<label for="f-img">Image affichée</label><select id="f-img" name="img">${options(choix, v.img)}</select>` : ''
}

export function ficheVetement(v, e) {
  const coche = (nom, texte, actif) => `<label class="case"><input type="checkbox" id="f-${nom}" name="${nom}"${actif ? ' checked' : ''}> ${texte}</label>`
  const niveaux = noms => noms.map((n, i) => [i + 1, n])
  const port = dernierPort(v.id, e.tenues, e.aujourdhui)
  const aujourdhui = e.tenues.some(t => t.id === e.aujourdhui && t.porteeLe && t.items.includes(v.id))
  const portee = aujourdhui ? 'Portée aujourd’hui' : port === null ? 'Pas encore portée' : `Portée il y a ${port} jour${port > 1 ? 's' : ''}`
  const enPreparation = !e.vetements.some(x => x.id === v.id)
  const enCreation = e.ia && ['attente', 'encours'].includes(v.rendu)
  return `<form method="dialog" data-id="${esc(v.id)}">
    <div class="fiche-photo">${image(v)}</div>
    <div class="champs"><h2 id="fiche-titre">${esc(v.nom)}</h2>
      <p class="tags">${etiquettesDe(v).map(t => `<i>${esc(t)}</i>`).join('')}</p><p class="note">${portee}</p>
      ${v.dispo === false || enPreparation ? '' : `<p class="actions"><button type="button" class="fort" data-act="tenues-avec" data-id="${esc(v.id)}"${e.occupe ? ' disabled' : ''}>5 tenues avec cette pièce</button></p>`}
      <label for="f-nom">Nom</label><input id="f-nom" name="nom" maxlength="60" required value="${esc(v.nom)}">
      <label for="f-tags">Étiquettes, 8 au plus, séparées par des virgules</label><input id="f-tags" name="tags" maxlength="200" value="${esc((v.tags ?? []).join(', '))}" placeholder="Coton, ample, uni">
      <label for="f-cat">Catégorie</label><select id="f-cat" name="cat">${options(Object.entries(CATEGORIES), v.cat)}</select>
      <div class="deux"><div><label for="f-chaleur">Chaleur</label><select id="f-chaleur" name="chaleur">${options(niveaux(CHALEURS), v.chaleur)}</select></div>
      <div><label for="f-formalite">Style</label><select id="f-formalite" name="formalite">${options(niveaux(STYLES), v.formalite)}</select></div></div>
      <fieldset><legend>Couleurs, 3 au plus</legend><div class="nuancier">${Object.entries(COULEURS).map(([k, hex]) =>
        `<label class="couleur" title="${majuscule(k)}"><input type="checkbox" id="f-c-${k}" name="couleurs" value="${k}" aria-label="${majuscule(k)}"${v.couleurs.includes(k) ? ' checked' : ''}><i style="background:${hex}"></i></label>`).join('')}</div></fieldset>
      ${choixImage(v)}
      ${v.renduErreur ? `<p class="note">Dernier essai raté : ${esc(v.renduErreur)}</p>` : ''}
      <div class="cases">${coche('lavage', 'Au lavage', v.dispo === false)}${coche('pluie', 'Protège de la pluie', v.pluie)}
      ${coche('sport', 'Vêtement de sport', v.sport)}${coche('motif', 'À motif', v.motif)}</div>
      <label for="f-notes">Notes pour le styliste</label><input id="f-notes" name="notes" maxlength="200" value="${esc(v.notes)}" placeholder="Taille un peu grand, à porter ouvert">
      <p class="actions">${e.ia && v.original ? `<button type="button" data-act="refaire" data-id="${esc(v.id)}"${enCreation ? ' disabled' : ''}>${v.propre ? 'Refaire l’image' : 'Créer l’image propre'}</button>` : ''}
        ${v.img && !enPreparation ? `<button type="button" data-act="essayer-piece" data-id="${esc(v.id)}">Essayer</button>` : ''}
        <button type="button" data-act="supprimer" data-id="${esc(v.id)}" class="danger">Supprimer</button></p></div>
    <p class="pied"><button type="button" data-act="fermer">Annuler</button><button type="submit" class="fort">Enregistrer</button></p></form>`
}
