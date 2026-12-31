// Petits blocs autour de la tenue : lavage, refus expliqué, et ce que le site a appris (dans le profil).
import { RAISONS, apprendre } from '../regles.js'
import { LAVABLES, tenueALaver } from '../port.js'
import { esc, image, jourLong, piecesDe } from './commun.js'

export function blocLavage(e) {
  const tenue = tenueALaver(e)
  const pieces = tenue ? piecesDe(tenue.items, e.vetements).filter(v => LAVABLES.includes(v.cat)) : []
  if (!pieces.length) return ''
  return `<section class="bloc lavage" data-k="lavage"><h3>Quelque chose part au lavage ?</h3>
    <p>Ta tenue ${tenue.date === e.aujourdhui ? 'd’aujourd’hui' : `du ${esc(jourLong(tenue.date).toLowerCase())}`}. Touche les pièces à laver.</p>
    <ul>${pieces.map(v => `<li data-k="lav-${esc(v.id)}"><button data-act="laver" data-id="${esc(v.id)}" aria-pressed="${v.dispo === false}"><span class="mini">${image(v)}</span><span>${esc(v.nom)}</span></button></li>`).join('')}</ul>
    <p class="actions"><button class="fort" data-act="lavage-fait" data-date="${esc(tenue.date)}">C’est bon</button></p></section>`
}

export const ficheRefus = (index, items, vetements) => `<div class="champs"><div class="titre"><h2 id="fiche-titre">Qu’est-ce qui ne va pas ?</h2><button data-act="fermer">Fermer</button></div>
  <p class="note">Un seul appui suffit. Les prochaines tenues en tiendront compte.</p>
  <div class="puces">${Object.entries(RAISONS).map(([k, n]) => `<button data-act="raison" data-i="${index}" data-raison="${k}">${n}</button>`).join('')}</div>
  <h3>Une pièce en particulier</h3><ul class="lignes">${piecesDe(items, vetements).map(v => `<li><button data-act="raison" data-i="${index}" data-raison="piece" data-piece="${esc(v.id)}"><span class="mini">${image(v)}</span><span><b>${esc(v.nom)}</b></span></button></li>`).join('')}</ul>
  <p class="actions"><button data-act="raison" data-i="${index}" data-raison="">Sans raison précise</button></p></div>`

const degres = n => { const x = Math.round(Math.abs(n)); return x > 1 ? 'nettement' : 'un peu' }

function appris(e) {
  const { ecartChaleur, piecesRefusees, pairesRefusees } = apprendre(e.refus, e.date, e.plan.occasion)
  const style = apprendre(e.refus, e.date, e.plan.occasion).ecartStyle
  const noms = [...piecesRefusees.keys()].map(id => e.vetements.find(v => v.id === id)?.nom).filter(Boolean)
  return [
    ecartChaleur && `Je t’habille ${degres(ecartChaleur)} ${ecartChaleur > 0 ? 'plus léger' : 'plus chaud'}.`,
    style && `Je vise ${style > 0 ? 'plus' : 'moins'} habillé pour les jours comme celui affiché.`,
    noms.length && `Je propose moins souvent : ${noms.join(', ')}.`,
    pairesRefusees.size && `J’évite d’associer ${[...pairesRefusees.keys()].map(p => p.replace('+', ' et ')).join(' ; ')}.`,
  ].filter(Boolean)
}

const NOTIFICATIONS = {
  inconnu: '<p class="note">Vérification…</p>',
  absent: '<p class="note">Ce navigateur ne sait pas recevoir de notifications.</p>',
  installer: '<p class="note">Sur iPhone, ajoute d’abord le site à l’écran d’accueil : bouton Partager de Safari, puis « Sur l’écran d’accueil ». Ouvre-le depuis cette icône et reviens ici.</p>',
  bloquees: '<p class="note">Les notifications sont bloquées pour ce site. Autorise-les dans les réglages de ton appareil, puis reviens ici.</p>',
  non: '<p class="actions"><button type="button" class="fort" data-act="notifier">M’envoyer une notification</button></p>',
  oui: '<p class="actions"><button type="button" data-act="notifier-essai">Envoyer un essai</button><button type="button" data-act="notifier-stop">Arrêter</button></p>',
}

/** Ces blocs bougent pendant que le formulaire du profil reste intact : ils sont mis à jour à part. */
export function blocsProfil(e) {
  const lignes = appris(e)
  return `<section class="bloc" data-k="notif"><h3>Le choix du soir</h3>
      <p>Chaque soir à ${e.profil.heureSoir} h, les idées pour le lendemain sont prêtes avec la météo à jour : tu gardes, tu écartes, et la gagnante est ta tenue.${e.notifications === 'oui' ? ' Cet appareil reçoit une notification.' : ''}</p>${NOTIFICATIONS[e.notifications]}</section>
    <section class="bloc" data-k="appris"><h3>Ce que j’ai appris de tes refus</h3>${lignes.length
      ? `<ul class="appris">${lignes.map(l => `<li>${esc(l)}</li>`).join('')}</ul><p class="actions"><button type="button" class="danger" data-act="oublier-retours">Oublier ces retours</button></p>`
      : '<p>Rien pour l’instant. Quand tu touches « Pas pour moi », dis ce qui ne va pas.</p>'}</section>`
}
