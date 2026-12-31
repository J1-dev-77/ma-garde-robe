// Écran « Tenue » : la tenue du jour portée par le mannequin, puis les autres idées.
import { CATEGORIES, manques, plage, signature } from '../moteur.js'
import { blocLavage } from './suivi.js'
import { vueChoix } from './choix.js'
import { vueSemaine } from './semaine.js'
import { essaiDe, estValidee } from '../mannequin.js'
import { urlPhoto } from '../stock.js'
import { PORTANT, attente, boutonsPhoto, esc, icone, image, jourLong, listeManques, majuscule, piecesDe, pucesOccasion, silhouette } from './commun.js'

const enregistree = (e, items) => e.looks.some(l => signature(l.items) === signature(items))

function accueil(e) {
  const liste = listeManques(manques(e.vetements))
  if (!liste) return `<div class="vide">${PORTANT}<h2>Pas encore de tenue pour ce jour</h2><p class="actions"><button class="fort" data-act="composer">Composer ma tenue</button></p></div>`
  return `<div class="vide">${PORTANT}<h2>${e.vetements.length ? `Il manque encore ${liste}` : 'Commence par ton dressing'}</h2>
    <p>${e.vetements.length ? 'Ajoute ces pièces pour recevoir des tenues complètes.' : 'Photographie quelques hauts, bas et chaussures, une pièce par photo. Le site les reconnaît, puis prépare tes tenues.'}</p>${boutonsPhoto()}</div>`
}

const boutonHabiller = (e, nom, classe = '') => `<button${classe && ` class="${classe}"`} data-act="habiller"${e.mannequin.cours ? ' disabled' : ''}>${nom}</button>`

function legende(e, tenue, cle, essai) {
  const echec = e.mannequin.echecs[cle]
  if (e.mannequin.cours === cle) return '<figcaption class="attente" role="status">Ton mannequin s’habille… Garde cette page ouverte.</figcaption>'
  if (echec) return `<figcaption role="status">${esc(majuscule(echec))} ${boutonHabiller(e, 'Réessayer', 'lien')}</figcaption>`
  return e.ia && !essai && estValidee(tenue) ? `<p class="voir">${boutonHabiller(e, 'Voir sur le mannequin', 'fort')}</p>` : ''
}

/** L'image de la tenue : les pièces assemblées, puis le mannequin quand tu l'as demandé. */
function figure(e, tenue, items) {
  const essai = essaiDe(e.essais, items)
  const cle = signature(items)
  return `<figure class="figure${e.mannequin.cours === cle ? ' creation' : ''}" data-k="${essai ? 'mannequin' : 'pieces'}">${essai
    ? `<img src="${esc(urlPhoto(essai.img))}" alt="Mannequin portant la tenue">` : silhouette(items, e.vetements)}${legende(e, tenue, cle, essai)}</figure>`
}

function vedette(e, tenue) {
  const i = tenue.choix ?? 0
  const p = tenue.propositions[i]
  const garde = enregistree(e, p.items)
  const off = e.occupe ? ' disabled' : ''
  const mannequin = e.ia ? boutonHabiller(e, essaiDe(e.essais, p.items) ? 'Refaire l’image' : 'Voir sur le mannequin') : ''
  const sales = piecesDe(p.items, e.vetements).filter(v => v.dispo === false).map(v => v.nom)
  return `<section class="vedette" data-k="vedette">${figure(e, tenue, p.items)}
    <div class="details"><div class="titre"><h3>${esc(p.titre)}</h3>
        <button class="rond" data-act="garder" data-i="${i}" aria-pressed="${garde}" aria-label="${garde ? 'Retirer des tenues enregistrées' : 'Enregistrer cette tenue'}">${icone('garder')}</button></div>
      <p>${esc(p.pourquoi)}</p>${sales.length ? `<p class="alerte">Au lavage : ${esc(sales.join(', '))}</p>` : ''}
      <ul class="lignes">${piecesDe(p.items, e.vetements).map(v => `<li data-k="l-${esc(v.id)}"><button data-act="ouvrir" data-id="${esc(v.id)}">
        <span class="mini">${image(v)}</span><span><b>${esc(v.nom)}</b><small>${esc(CATEGORIES[v.cat])}</small></span></button></li>`).join('')}</ul>
      ${tenue.porteeLe ? `<p class="actions"><button data-act="portee" data-id="${esc(tenue.id)}" aria-pressed="true" class="portee">Portée aujourd’hui</button><button class="lien" data-act="portee" data-id="${esc(tenue.id)}" aria-pressed="true">Annuler</button>${mannequin}</p>`
    : `<p class="actions">${e.decalage === 0 ? `<button class="fort" data-act="portee" data-id="${esc(tenue.id)}" aria-pressed="false"${off}>Je la porte aujourd’hui</button>` : ''}
        <button${e.decalage === 0 ? '' : ' class="fort"'} data-act="jeu"${off}>${tenue.choisieLe ? 'Rejouer le choix' : 'Choisir entre 5 idées'}</button>
        ${estValidee(tenue) ? mannequin : `<button data-act="porter" data-i="${i}"${off}>Je choisis celle-ci</button>`}
        <button data-act="composer"${off}>Une autre tenue</button>
        <button data-act="retoucher" data-i="${i}">Modifier</button>
        <button data-act="refuser" data-i="${i}"${off}>Pas pour moi</button></p>`}</div></section>`
}

function autres(e, tenue) {
  const liste = tenue.propositions.map((p, i) => ({ p, i })).filter(({ i }) => i !== (tenue.choix ?? 0))
  if (!liste.length || tenue.porteeLe) return ''
  return `<section class="bande" data-k="autres"><div class="titre"><h3>Autres idées</h3>
      <div class="fleches"><button class="rond" data-act="defiler" data-sens="-1" aria-label="Voir les précédentes">${icone('arriere')}</button><button class="rond" data-act="defiler" data-sens="1" aria-label="Voir les suivantes">${icone('avant')}</button></div></div>
    <ul class="carrousel" id="carrousel" tabindex="0" aria-label="Autres idées de tenues">${liste.map(({ p, i }) => `<li data-k="p-${esc(signature(p.items))}">
      <button class="idee" data-act="porter" data-i="${i}"${e.occupe ? ' disabled' : ''}>${silhouette(p.items, e.vetements, false)}<b>${esc(p.titre)}</b><small>Porter celle-ci</small></button></li>`).join('')}</ul></section>`
}

function meteo(e) {
  const m = e.meteoJour
  const off = e.occupe ? ' disabled' : ''
  return `<section class="bloc" data-k="meteo"><h3>Météo${e.ville ? ` à ${esc(e.ville.split(',')[0])}` : ''}</h3>
    ${m ? `<p class="temperature"><b>${m.max}°</b>${m.min === m.max ? '' : ` min. ${m.min}°`}</p>
      <p>${m.resume ? `${esc(majuscule(m.resume))}. ` : ''}Pluie ${m.pluie} %, vent ${m.vent} km/h.${m.origine === 'web' ? ' <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>' : ''}</p>`
    : `<p>${e.ville ? 'Pas encore de prévision pour ce jour.' : 'Indique ta ville dans <a href="#profil">ton profil</a> pour une prévision automatique.'}</p>`}
    <p class="actions">${e.ville ? `<button data-act="meteo"${off}>${m ? 'Actualiser' : 'Chercher la météo'}</button>` : ''}
    <button data-act="meteo-main">${m ? 'Corriger' : 'Saisir à la main'}</button></p></section>`
}

const demande = e => `<form id="demande"><label for="note-jour" class="cache">De quoi as-tu besoin ?</label>
    <input id="note-jour" maxlength="300" value="${esc(e.plan.note)}" placeholder="Je veux être beau au travail, 12 degrés" autocomplete="off" enterkeyhint="go">
    <button type="submit" class="fort rond" aria-label="Composer"${e.occupe ? ' disabled' : ''}>${icone('envoyer')}</button></form>`

const resumeMeteo = e => (e.meteoJour ? `, ${plage(e.meteoJour)}${e.meteoJour.pluie >= 50 ? ', pluie' : ''}` : '')

const TITRES = ['Aujourd’hui', 'Demain']
const titreJour = e => (e.semaine ? 'Ma semaine' : TITRES[e.decalage] ?? jourLong(e.date).split(' ')[0])

const imposee = e => {
  const v = e.vetements.find(x => x.id === e.plan.autour)
  return v ? `<p class="imposee" data-k="imposee"><span class="mini">${image(v)}</span><span>Autour de : <b>${esc(v.nom)}</b></span><button class="lien" data-act="sans-piece"${e.occupe ? ' disabled' : ''}>Retirer</button></p>` : ''
}

export function vueTenue(e) {
  if (!e.semaine && e.choix?.date === e.date) return `<div data-k="choix">${vueChoix(e, titreJour(e))}</div>`
  const tenue = e.tenues.find(t => t.id === e.date)
  const choisie = tenue?.propositions?.[tenue.choix ?? 0]
  const prete = choisie?.items.some(id => e.vetements.some(v => v.id === id)) && choisie
  const complet = !manques(e.vetements).length
  return `<div class="tete"><div><h2>${titreJour(e)}</h2>
      <p>${e.semaine ? 'Touche un jour pour voir sa tenue.' : `${esc(jourLong(e.date))}${resumeMeteo(e)}`}</p></div>
    <div class="bascule" role="group" aria-label="Jour">
      <button data-act="jour" data-jour="0" aria-pressed="${!e.semaine && e.decalage === 0}"${e.occupe ? ' disabled' : ''}>Aujourd’hui</button>
      <button data-act="jour" data-jour="1" aria-pressed="${!e.semaine && e.decalage === 1}"${e.occupe ? ' disabled' : ''}>Demain</button>
      <button data-act="semaine" aria-pressed="${e.semaine || e.decalage > 1}"${e.occupe ? ' disabled' : ''}>Semaine</button></div></div>
    ${e.semaine ? `<div data-k="semaine">${vueSemaine(e)}</div>` : `<div data-k="jour">${unJour(e, tenue, prete, complet)}</div>`}`
}

function unJour(e, tenue, prete, complet) {
  return `${blocLavage(e)}
    ${complet ? `${demande(e)}${pucesOccasion(e)}${imposee(e)}` : ''}
    ${attente(e)}
    ${prete ? vedette(e, tenue) + autres(e, tenue) : e.occupe ? '<div class="figure fantome" data-k="fantome"></div>' : accueil(e)}
    <div class="colonnes" data-k="colonnes">${meteo(e)}
      ${e.ia ? `<section class="bloc" data-k="look"><h3>Déjà habillé ?</h3><p>Prends ton look en photo : le styliste le note et te dit quoi ajuster. La photo n’est pas enregistrée.</p>
        <p class="actions"><button data-act="look"${e.occupe ? ' disabled' : ''}>Noter mon look</button></p></section>` : ''}</div>`
}
