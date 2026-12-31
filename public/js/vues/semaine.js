// Vue « Semaine » : sept jours d'un coup d'œil, puis la valise.
import { OCCASIONS, ajouterJours, lireDate, manques, plage } from '../moteur.js'
import { completerPlan } from '../regles.js'
import { MAX_JOURS_VOYAGE } from '../demande.js'
import { attente, esc, image, jourLong, majuscule, options, piecesDe, silhouette } from './commun.js'
import { RAYONS } from './armoire.js'

const JOURS = [0, 1, 2, 3, 4, 5, 6]
const jourCourt = cle => majuscule(lireDate(cle).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' }))
const ciel = m => (m ? `${plage(m)}${m.pluie >= 50 ? ', pluie' : ''}` : '')

function carteJour(e, j) {
  const date = ajouterJours(e.aujourdhui, j)
  const tenue = e.tenues.find(t => t.id === date)
  const plan = completerPlan(e.plans.find(p => p.id === date), e.profil, date)
  const meteo = e.meteo.find(m => m.id === date && (m.origine === 'main' || m.ville === (plan.ville || e.profil.ville)))
  const infos = [OCCASIONS[tenue?.occasion ?? plan.occasion]?.nom, ciel(meteo)].filter(Boolean).join(', ')
  return `<li data-k="sem-${date}"><button class="idee" data-act="jour" data-jour="${j}">
    ${tenue ? silhouette(tenue.items, e.vetements, false) : '<span class="silhouette libre">Pas encore de tenue</span>'}
    <b>${j === 0 ? 'Aujourd’hui' : esc(jourCourt(date))}</b><small>${esc(infos)}</small>${tenue?.porteeLe ? '<small class="faite">Portée</small>' : ''}</button></li>`
}

const formulaire = (e, v) => `<form id="voyage"><div class="deux">
    <div><label for="v-lieu">Destination</label><input id="v-lieu" name="destination" maxlength="60" required placeholder="Lisbonne" autocomplete="off" value="${esc(v?.destination ?? '')}"></div>
    <div><label for="v-debut">Départ</label><input id="v-debut" name="debut" type="date" required min="${e.aujourdhui}" value="${esc(v && v.debut >= e.aujourdhui ? v.debut : ajouterJours(e.aujourdhui, 1))}"></div>
    <div><label for="v-duree">Nombre de jours</label><input id="v-duree" name="duree" type="number" inputmode="numeric" min="1" max="${MAX_JOURS_VOYAGE}" required value="${v?.duree ?? 4}"></div>
    <div><label for="v-occasion">Plutôt</label><select id="v-occasion" name="occasion">${options(Object.entries(OCCASIONS).map(([k, o]) => [k, o.nom]), v?.occasion ?? 'quotidien')}</select></div></div>
    <p class="actions"><button type="submit" class="fort"${e.occupe ? ' disabled' : ''}>${v ? 'Refaire ma valise' : 'Préparer ma valise'}</button></p></form>`

function contenu(e, v) {
  const pieces = piecesDe(v.pieces, e.vetements)
  const prises = pieces.filter(p => v.prises?.includes(p.id)).length
  const rayons = Object.entries(RAYONS).map(([cat, nom]) => [nom, pieces.filter(p => p.cat === cat)]).filter(([, l]) => l.length)
  return `<div class="contenu-valise"><p class="etat-ajouts" role="status"><b>${pieces.length} pièces pour ${v.duree} jour${v.duree > 1 ? 's' : ''}</b>, ${prises} dans la valise.
      ${v.estimee ? '<br>Départ trop lointain pour une prévision : j’ai pris la météo de l’an dernier aux mêmes dates.' : ''}</p>
    ${v.tenues.length < v.duree ? '<p class="alerte">Pas assez de pièces disponibles pour chaque jour.</p>' : ''}
    <div class="liste-valise">${rayons.map(([nom, l]) => `<div><h4>${nom}</h4><ul>${l.map(p => `<li data-k="val-${esc(p.id)}"><button data-act="valise-piece" data-id="${esc(p.id)}" aria-pressed="${Boolean(v.prises?.includes(p.id))}">
      <span class="mini">${image(p)}</span><span>${esc(p.nom)}</span></button></li>`).join('')}</ul></div>`).join('')}</div>
    <h4>Jour par jour</h4>
    <ul class="carrousel" tabindex="0" aria-label="Tenues du voyage">${v.tenues.map(t => `<li data-k="voy-${t.date}"><div class="idee">${silhouette(t.items, e.vetements, false)}<b>${esc(jourCourt(t.date))}</b><small>${esc(ciel(t.meteo))}</small></div></li>`).join('')}</ul>
    <p class="actions"><button data-act="valise-programmer"${e.occupe ? ' disabled' : ''}>Mettre au programme</button><button class="danger" data-act="valise-vider">Vider la valise</button></p></div>`
}

export function vueSemaine(e) {
  const semaine = JOURS.map(j => e.tenues.find(t => t.id === ajouterJours(e.aujourdhui, j)))
  const complete = semaine.every(Boolean)
  const v = e.reglages.find(r => r.id === 'valise')
  if (manques(e.vetements).length) return '<div class="vide"><h2>Il manque des pièces</h2><p>Ajoute au moins un haut, un bas et des chaussures pour préparer ta semaine.</p></div>'
  return `${attente(e)}<ul class="jours">${JOURS.map(j => carteJour(e, j)).join('')}</ul>
    <p class="actions">${complete ? `<button data-act="semaine-refaire"${e.occupe || !semaine.some(t => t.semaine && !t.porteeLe) ? ' disabled' : ''}>Proposer une autre semaine</button>`
      : `<button class="fort" data-act="semaine-preparer"${e.occupe ? ' disabled' : ''}>Préparer ma semaine</button>`}</p>
    <p class="note">Les occasions viennent de ta semaine type, dans <a href="#profil">ton profil</a>. Les tenues que tu as choisies ou portées ne changent pas.</p>
    <section class="bloc valise" id="valise" data-k="valise"><h3>${v ? `Valise pour ${esc(v.destination.split(',')[0])}` : 'Tu pars en voyage ?'}</h3>
      <p>${v ? `Départ le ${esc(jourLong(v.debut).toLowerCase())}.` : 'Dis où et combien de jours : tu reçois une petite liste de pièces qui vont toutes ensemble.'}</p>
      ${v ? contenu(e, v) : ''}${formulaire(e, v)}</section>`
}
