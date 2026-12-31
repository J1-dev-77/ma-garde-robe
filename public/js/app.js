// Point d'entrée : affichage, navigation et événements. Les actions vivent dans leurs propres fichiers.
import { normaliserMeteo, normaliserVetement } from './moteur.js'
import { ideesAchat, messageErreur } from './ia.js'
import { ouvrirStock } from './stock.js'
import {
  $, annoncer, brancherAffichage, changer, contexteStyliste, ecrire, etat, fournirStock, lecture, occuper, stock,
} from './etat.js'
import { appeler } from './serveur.js'
import { avancer, pivoter, refaire } from './atelier.js'
import { SANS_NOM, actualiserMeteo, basculerLook, changerOccasion, demander, faireTenues, garderTenue, porter, programmer, refuser, sansPieceImposee, tenuesAutomatiques, tenuesAvec } from './tenues.js'
import * as jeu from './choix.js'
import { brancherGlisser, envoyerCarte } from './glisser.js'
import * as port from './port.js'
import { cocherPiece, preparerSemaine, preparerVoyage, programmerValise, viderValise } from './voyage.js'
import { activerNotifications, arreterNotifications, essayerNotification, lireNotifications } from './notifications.js'
import { blocsProfil, ficheRefus } from './vues/suivi.js'
import * as studio from './studio.js'
import { ajouterPhotos, noterLook, supprimerVetement } from './photos.js'
import { vueTenue } from './vues/tenue.js'
import { choixPiece, ficheVetement, vueArmoire } from './vues/armoire.js'
import { fenetreIdees, vueStudio } from './vues/studio.js'
import { ficheLook, ficheMeteo, vueProfil } from './vues/divers.js'
import { vueEssayage } from './vues/essayage.js'
import * as essayage from './essayage.js'
import { habiller, mannequinDuJour } from './mannequin.js'
import { descriptionApres } from './planche.js'
import { brancherCamera, declencher, fermerCamera, ouvrirCamera } from './camera.js'
import { morph } from './morph.js'
import { icone } from './vues/commun.js'
import { allerAuRayon, allumerRayon, brancherReperes, retenir, retrouver } from './reperes.js'

const DELAI_SAISIE = 700
const SEUIL_GLISSER = 6
const PAS_CLAVIER = 4
const MAX_COULEURS = 3
const VUES = { tenue: vueTenue, armoire: vueArmoire, essayage: vueEssayage, studio: vueStudio, profil: vueProfil }
const MESSAGES_ENTREE = { mot_de_passe: 'Ce n’est pas le bon mot de passe.', trop_d_essais: 'Trop d’essais. Réessaie dans une heure.', hors_ligne: 'Pas de connexion internet.' }
let vueAffichee = ''
let suppressionDemandee = ''
let minuteurProfil = 0
let profilTouche = new Set() // champs modifiés depuis le dernier enregistrement
let idees = []
let remplacer = '' // pièce du Studio à échanger, ou vide pour un ajout
let glisse = null
let appui = false // un bouton est enfoncé : redessiner maintenant ferait perdre le clic
let profilEnCours = Promise.resolve()

const trouver = id => etat.vetements.find(v => v.id === id)
const tenueDuJour = () => { const e = lecture(); return e.tenues.find(t => t.id === e.date) }

// --- Affichage ---
function afficher() {
  if (!etat.pret || glisse || appui) return
  const demandee = location.hash.slice(1)
  const nom = Object.hasOwn(VUES, demandee) ? demandee : 'tenue'
  document.querySelectorAll('nav a').forEach(a => (a.hash === `#${nom}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')))
  if (nom === 'profil' && etat.volet === 'reglages' && $('profil')) { morph($('blocs-profil'), blocsProfil(lecture())); return } // le formulaire n'est jamais redessiné pendant la saisie
  const memeVue = vueAffichee === nom
  const html = VUES[nom](lecture())
  if (!memeVue) retenir(vueAffichee)
  if (memeVue) morph($('vue'), html)
  else $('vue').innerHTML = html
  if (!memeVue) retrouver(nom) // on revient là où on était dans cet écran
  allumerRayon()
  vueAffichee = nom
  if (nom === 'tenue') queueMicrotask(mannequinDuJour)
}

let ficheModifiee = false
function ouvrirFiche(html) {
  ficheModifiee = false
  $('fiche').innerHTML = html
  if (!$('fiche').open) $('fiche').showModal()
  $('fiche').scrollTop = 0
}

/** Pour un résultat tardif : n'écrase jamais une fiche en cours de saisie. */
async function ouvrirQuandLibre(html) {
  if ($('fiche').open) await new Promise(ok => $('fiche').addEventListener('close', ok, { once: true }))
  ouvrirFiche(html)
}

// --- Fiches ---
function validerFiche(form) {
  const champs = new FormData(form)
  if (form.dataset.meteo) {
    const meteo = normaliserMeteo(Object.fromEntries(champs))
    if (!meteo) { annoncer('Ces températures semblent incorrectes.'); return false }
    const date = form.dataset.meteo
    return ecrire(stock.enregistrer('meteo', date, { ...meteo, date, sources: [], origine: 'main', maj: Date.now() }))
  }
  const v = trouver(form.dataset.id)
  if (!v) return true
  if (!String(champs.get('nom')).trim()) { annoncer('Donne un nom à cette pièce.'); return false }
  const fiche = normaliserVetement({
    ...Object.fromEntries(champs), couleurs: champs.getAll('couleurs'),
    pluie: champs.has('pluie'), sport: champs.has('sport'), motif: champs.has('motif'),
  })
  const img = [v.propre, v.decoupe, v.original].find(id => id && id === champs.get('img'))
  return ecrire(stock.modifier('vetements', v.id, { ...fiche, description: descriptionApres(v, fiche.couleurs), ...(img && { img }), dispo: !champs.has('lavage'), aVerifier: false }))
}

/** N'envoie que les champs touchés ici : un réglage changé sur un autre appareil n'est pas remis à l'ancienne valeur. */
function enregistrerProfil() {
  clearTimeout(minuteurProfil)
  minuteurProfil = 0
  const form = $('profil')
  if (!form) return
  const c = Object.fromEntries(new FormData(form))
  const semaine = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [i, c[`j${i}`]]))
  const saisi = {
    ville: c.ville.trim(), style: c.style.trim(), eviter: c.eviter.trim(), frilosite: Number(c.frilosite), mannequin: Boolean(c.mannequin), heureSoir: Number(c.heureSoir),
  }
  const { id: _, ...profil } = lecture().profil
  const jours = Object.fromEntries(Object.entries(semaine).filter(([i]) => profilTouche.has(`j${i}`)))
  const champs = Object.fromEntries(Object.entries(saisi).filter(([nom]) => profilTouche.has(nom)))
  const envoyes = profilTouche
  profilEnCours = ecrire(stock.enregistrer('reglages', 'profil', { ...profil, ...champs, semaine: { ...profil.semaine, ...jours } }))
    .then(ok => { if (ok && envoyes === profilTouche) profilTouche = new Set() }) // une saisie arrivée entre-temps, ou un échec, garde sa liste
}

const analyserAchats = () => occuper('Analyse de ta garde-robe…', async () => {
  const liste = await ideesAchat(contexteStyliste())
  await ecrire(stock.enregistrer('reglages', 'achats', { idees: liste, maj: Date.now() }))
})

// Le nom est lu dans le champ : sur iPhone, toucher un bouton ne valide pas la saisie en cours.
const tenueStudio = () => ({ items: studio.idsStudio(), titre: $('titre-look')?.value.trim() || SANS_NOM, lookId: etat.studio.lookId })
const versStudio = tenue => { studio.charger(tenue); $('fiche').close(); location.hash = '#studio' }
const look = b => etat.looks.find(l => l.id === b.dataset.id)
const proposition = b => tenueDuJour()?.propositions[Number(b.dataset.i)]

/** Premier appui : le bouton demande confirmation. Deuxième : l'action part. */
function confirmer(b, action) {
  if (b.dataset.sur) return action()
  b.dataset.sur = '1'
  b.textContent = 'Confirmer'
  return undefined
}

function envoyerVoyage(form) {
  const { destination, debut, duree, occasion } = Object.fromEntries(new FormData(form))
  return preparerVoyage({ destination: destination.trim(), debut, duree: Number(duree), occasion })
}

// --- Boutons ---
const ACTIONS = {
  camera: () => ouvrirCamera(() => $('photo-appareil').click()),
  ajouter: () => (matchMedia('(pointer: coarse)').matches ? ACTIONS.camera() : ACTIONS.galerie()),
  declencher: () => declencher(f => ajouterPuisProposer([f])),
  'fermer-camera': () => { const prises = $('camera-compte').textContent; fermerCamera(); if (prises) location.hash = '#armoire' },
  'galerie-camera': () => { fermerCamera(); $('photos-galerie').click() },
  galerie: () => $('photos-galerie').click(),
  look: () => { $('fiche').close(); $('photo-look').click() },
  jour: b => { const venaitDeSemaine = etat.semaine; changer({ decalage: Number(b.dataset.jour), semaine: false }); if (venaitDeSemaine) scrollTo(0, 0); tenuesAutomatiques() },
  semaine: () => changer({ semaine: true }),
  'semaine-preparer': () => preparerSemaine(),
  'semaine-refaire': () => preparerSemaine({ refaire: true }),
  'valise-piece': b => cocherPiece(b.dataset.id),
  'valise-programmer': programmerValise,
  'valise-vider': b => confirmer(b, viderValise),
  composer: () => faireTenues(),
  jeu: jeu.ouvrirChoix, 'jeu-quitter': jeu.quitterChoix, 'jeu-revenir': jeu.reprendreCoup, 'jeu-autres': jeu.autresIdees,
  'jeu-oui': () => envoyerCarte(true, jeu.repondre),
  'jeu-non': () => envoyerCarte(false, jeu.repondre),
  'jeu-elire': b => jeu.elire(b.dataset.cle),
  habiller: () => {
    document.querySelector('.vedette .figure')?.scrollIntoView({ block: 'nearest', behavior: 'instant' }) // le bouton peut être loin sous l'image
    return habiller(tenueDuJour()?.items ?? [], lecture().date)
  },
  defiler: b => $('carrousel').scrollBy({ left: Number(b.dataset.sens) * $('carrousel').firstElementChild.offsetWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
  porter: b => porter(Number(b.dataset.i)),
  refuser: b => { const p = proposition(b); if (p) ouvrirFiche(ficheRefus(Number(b.dataset.i), p.items, etat.vetements)) },
  raison: b => { $('fiche').close(); return refuser(Number(b.dataset.i), { raison: b.dataset.raison, piece: b.dataset.piece }) },
  'tenues-avec': b => { $('fiche').close(); return tenuesAvec(b.dataset.id) },
  'sans-piece': sansPieceImposee,
  laver: b => port.laver(b.dataset.id),
  'lavage-fait': b => port.lavageFait(b.dataset.date),
  'tout-propre': port.toutPropre,
  notifier: activerNotifications, 'notifier-stop': arreterNotifications, 'notifier-essai': essayerNotification,
  'oublier-retours': b => confirmer(b, port.oublierRetours),
  garder: b => basculerLook(proposition(b)),
  retoucher: b => versStudio(proposition(b)),
  occasion: b => changerOccasion(b.dataset.cle),
  meteo: () => occuper('Recherche de la météo…', actualiserMeteo),
  'meteo-main': () => { const { meteoJour, date } = lecture(); ouvrirFiche(ficheMeteo(meteoJour, date)) },

  onglet: b => changer({ onglet: b.dataset.cle }),
  rayon: b => allerAuRayon(b.dataset.cle),
  filtre: b => changer({ filtre: etat.filtre === b.dataset.cle ? '' : b.dataset.cle }),
  etiquette: b => changer({ etiquettes: etat.etiquettes.includes(b.dataset.cle) ? etat.etiquettes.filter(t => t !== b.dataset.cle) : [...etat.etiquettes, b.dataset.cle] }),
  'tout-afficher': () => { $('recherche').value = ''; changer({ filtre: '', etiquettes: [], recherche: '' }) },
  ouvrir: b => { suppressionDemandee = ''; const v = trouver(b.dataset.id); if (v) ouvrirFiche(ficheVetement(v, lecture())) },
  preparation: () => { changer({ volet: 'ajouts' }); location.hash = '#profil' },
  volet: async b => {
    if (minuteurProfil) enregistrerProfil()
    await profilEnCours // les réglages tout juste saisis doivent se retrouver au retour
    changer({ volet: b.dataset.cle })
  },
  pivoter: b => { b.disabled = true; return ecrire(pivoter(b.dataset.id)).finally(() => { b.disabled = false }) },
  refaire: b => { $('fiche').close(); return ecrire(refaire(b.dataset.id)) },
  sortir: async () => { if (await ecrire(appeler('sortir', { methode: 'POST' }))) location.reload() },
  fermer: () => $('fiche').close(),
  supprimer: b => {
    if (suppressionDemandee !== b.dataset.id) {
      suppressionDemandee = b.dataset.id
      b.textContent = 'Confirmer la suppression'
      return undefined
    }
    $('fiche').close()
    return supprimerVetement(trouver(b.dataset.id))
  },
  programmer: b => programmer(look(b)),
  'retoucher-look': b => versStudio({ ...look(b), lookId: b.dataset.id }),
  oublier: b => confirmer(b, () => ecrire(stock.supprimer('looks', b.dataset.id))),
  portee: b => port.marquerPortee(b.dataset.id, b.getAttribute('aria-pressed') !== 'true'),

  annuler: studio.annuler, retablir: studio.retablir,
  vider: () => { if ($('titre-look')) $('titre-look').value = ''; studio.vider() },
  'ajouter-piece': b => { remplacer = ''; choisirPiece('Ajouter une pièce', v => !b.dataset.cat || v.cat === b.dataset.cat) },
  echanger: () => {
    remplacer = etat.choisie
    const cat = trouver(remplacer)?.cat
    choisirPiece('Remplacer par', v => v.cat === cat)
  },
  prendre: b => { $('fiche').close(); if (remplacer) studio.remplacerPiece(remplacer, b.dataset.id); else studio.ajouterPiece(b.dataset.id) },
  retirer: () => studio.retirerPiece(etat.choisie),
  devant: () => studio.devant(etat.choisie),
  noter: studio.noterStudio,
  idees: async () => { idees = (await studio.chercherIdees()) ?? []; if (idees.length) ouvrirQuandLibre(fenetreIdees(idees, lecture())) },
  adopter: b => versStudio(idees[Number(b.dataset.i)]),
  'garder-studio': async () => { const id = await garderTenue(tenueStudio()); if (typeof id === 'string') studio.rattacher(id) },
  'programmer-studio': () => programmer(tenueStudio()),
  achats: analyserAchats,

  enfiler: b => essayage.basculerPiece(b.dataset.id),
  'enfiler-jour': essayage.essayerJour,
  'essayer-piece': b => { $('fiche').close(); essayage.essayerPiece(b.dataset.id) },
  revoir: b => { essayage.essayer(etat.essais.find(x => x.id === b.dataset.id)?.items ?? []); scrollTo(0, 0) },
  deshabiller: essayage.vider,
  'creer-portee': essayage.creerPortee,
  'retirer-image': essayage.retirerImage,
  'garder-essayage': () => garderTenue(essayage.tenueEssayee()),
  'programmer-essayage': () => programmer(essayage.tenueEssayee()),
}

function choisirPiece(titre, filtre) {
  const poses = studio.idsStudio()
  ouvrirFiche(choixPiece(lecture().vetements.filter(v => filtre(v) && !poses.includes(v.id)), titre))
}

// --- Déplacer les pièces du Studio ---
function brancherStudio() {
  const position = ev => {
    const r = $('toile').getBoundingClientRect()
    return [glisse.x + ((ev.clientX - glisse.cx) / r.width) * 100, glisse.y + ((ev.clientY - glisse.cy) / r.height) * 100]
  }
  $('vue').addEventListener('pointerdown', ev => {
    const el = ev.target.closest('[data-piece]')
    if (!el || ev.button || glisse) return
    const p = etat.studio.pieces.find(x => x.id === el.dataset.piece)
    glisse = { el, doigt: ev.pointerId, id: p.id, x: p.x, y: p.y, cx: ev.clientX, cy: ev.clientY, bouge: false }
    el.setPointerCapture(ev.pointerId)
  })
  $('vue').addEventListener('pointermove', ev => {
    if (glisse?.doigt !== ev.pointerId) return
    if (Math.hypot(ev.clientX - glisse.cx, ev.clientY - glisse.cy) > SEUIL_GLISSER) glisse = { ...glisse, bouge: true }
    if (!glisse.bouge) return
    const [x, y] = position(ev)
    glisse.el.style.left = `${x}%`
    glisse.el.style.top = `${y}%`
  })
  $('vue').addEventListener('pointerup', ev => {
    if (glisse?.doigt !== ev.pointerId) return
    const [x, y] = position(ev)
    const { id, bouge } = glisse
    glisse = null
    if (bouge) studio.deplacer(id, x, y)
    else afficher()
  })
  $('vue').addEventListener('pointercancel', () => { glisse = null; afficher() })
  $('vue').addEventListener('click', ev => {
    const id = ev.target.closest('[data-piece]')?.dataset.piece
    if (id && id !== etat.choisie) changer({ choisie: id })
  })
  $('vue').addEventListener('keydown', ev => {
    const p = etat.studio.pieces.find(x => x.id === ev.target.dataset?.piece)
    const pas = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]
    if (!p || !pas) return
    ev.preventDefault()
    studio.deplacer(p.id, p.x + pas[0] * PAS_CLAVIER, p.y + pas[1] * PAS_CLAVIER)
  })
}

const ajouterPuisProposer = async fichiers => { await ajouterPhotos(fichiers); tenuesAutomatiques() }

async function montrerAvis(fichier) {
  const resultat = await noterLook(fichier)
  if (!resultat) return
  const url = URL.createObjectURL(resultat.photo)
  await ouvrirQuandLibre(ficheLook(url, resultat.avis))
  $('fiche').addEventListener('close', () => URL.revokeObjectURL(url), { once: true })
}

function brancherAppui() {
  const relacher = () => setTimeout(() => { if (appui) { appui = false; afficher() } }) // après le clic
  addEventListener('pointerdown', () => { appui = true }, true)
  for (const fin of ['pointerup', 'pointercancel', 'contextmenu', 'blur']) addEventListener(fin, relacher, true)
}

/** Glisser des photos n'importe où sur la page les ajoute à la garde-robe. */
function brancherDepot() {
  const contientFichiers = ev => ev.dataTransfer?.types.includes('Files')
  const montrer = actif => document.body.classList.toggle('depot', actif)
  addEventListener('dragover', ev => { if (contientFichiers(ev)) { ev.preventDefault(); montrer(etat.pret) } })
  addEventListener('dragleave', ev => { if (!ev.relatedTarget) montrer(false) })
  addEventListener('drop', ev => {
    if (!contientFichiers(ev)) return
    ev.preventDefault()
    montrer(false)
    const photos = [...ev.dataTransfer.files].filter(f => f.type.startsWith('image/') || /\.hei[cf]$/i.test(f.name))
    if (!etat.pret) return
    if (!photos.length) { annoncer('Dépose des photos (JPEG ou PNG).'); return }
    location.hash = '#armoire'
    ajouterPuisProposer(photos)
  })
}

/** Au retour sur la page : données à jour (un autre appareil a pu les changer), puis suite du travail. */
async function reprendre() {
  if (!stock) return
  try { await stock.recharger() } catch (erreur) {
    console.error('reprise', erreur)
    if (erreur?.code === 'connexion') { annoncer(messageErreur(erreur), 0); return }
  }
  if (etat.ia) avancer()
  tenuesAutomatiques()
}

function brancherEvenements() {
  brancherAppui()
  brancherReperes()
  brancherCamera()
  brancherStudio()
  brancherGlisser($('vue'), jeu.repondre)
  document.addEventListener('click', ev => {
    const bouton = ev.target.closest('[data-act]')
    if (bouton && stock) ACTIONS[bouton.dataset.act]?.(bouton)
  })
  $('fiche').addEventListener('submit', async ev => {
    ev.preventDefault()
    if (await validerFiche(ev.target)) $('fiche').close()
  })
  $('vue').addEventListener('submit', ev => {
    ev.preventDefault()
    if (ev.target.id === 'voyage') { envoyerVoyage(ev.target); return }
    if (ev.target.id !== 'demande') return
    const texte = $('note-jour').value.trim()
    if (texte || lecture().plan.note) demander(texte)
    else faireTenues()
  })
  $('vue').addEventListener('input', ev => {
    if (ev.target.id === 'recherche') changer({ recherche: ev.target.value })
    if (!ev.target.closest('#profil')) return
    profilTouche = new Set([...profilTouche, ev.target.name])
    clearTimeout(minuteurProfil)
    minuteurProfil = setTimeout(enregistrerProfil, DELAI_SAISIE)
  })
  $('fiche').addEventListener('change', ev => {
    if (ev.target.name !== 'couleurs' || !ev.target.checked) return
    if ($('fiche').querySelectorAll('[name=couleurs]:checked').length <= MAX_COULEURS) return
    ev.target.checked = false
    annoncer('Trois couleurs au plus. Décoche-en une d’abord.')
  })
  // Clic à côté : on ferme. Pas si le geste a commencé dans la fiche, comme en sélectionnant du texte.
  let debutDehors = false
  $('fiche').addEventListener('input', () => { ficheModifiee = true })
  $('fiche').addEventListener('pointerdown', ev => { debutDehors = ev.target === $('fiche') })
  $('fiche').addEventListener('click', ev => { if (debutDehors && ev.target === $('fiche')) $('fiche').close() })
  $('vue').addEventListener('change', ev => {
    if (ev.target.id === 'titre-look') studio.nommer(ev.target.value.trim())
  })
  const surFichiers = (id, suite) => $(id).addEventListener('change', ev => {
    const fichiers = [...ev.target.files]
    ev.target.value = ''
    if (fichiers.length) suite(fichiers)
  })
  surFichiers('photos-galerie', ajouterPuisProposer)
  surFichiers('photo-appareil', ajouterPuisProposer)
  surFichiers('photo-look', ([f]) => montrerAvis(f))
  brancherDepot()
  // La notification du soir a été touchée alors que le site était déjà ouvert.
  navigator.serviceWorker?.addEventListener('message', ev => {
    if (ev.data === 'choix' && etat.pret) jeu.choixDuSoir()
  })
  addEventListener('hashchange', async () => {
    if ($('fiche').open && !ficheModifiee) $('fiche').close() // « Précédent » : la fiche ne reste pas par-dessus un autre écran, sauf saisie en cours
    if (location.hash === '#choix' && etat.pret) { jeu.choixDuSoir(); return }
    if (minuteurProfil) enregistrerProfil()
    afficher()
    await profilEnCours // la ville tout juste saisie doit compter
    tenuesAutomatiques()
  })
  // Page laissée ouverte : au réveil, on passe au bon jour et on prépare les nouvelles tenues.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (minuteurProfil) enregistrerProfil(); return }
    reprendre()
  })
}

// --- Démarrage ---
const attendreMotDePasse = () => new Promise(ok => {
  $('vue').innerHTML = `<form id="entree" class="vide"><h2>Ton dressing est privé</h2>
    <label for="motdepasse">Mot de passe</label><input id="motdepasse" type="password" required autocomplete="current-password">
    <p class="actions centre"><button type="submit" class="fort">Entrer</button></p></form>`
  $('entree').addEventListener('submit', async ev => {
    ev.preventDefault()
    try {
      await appeler('entrer', { methode: 'POST', json: { motdepasse: $('motdepasse').value } })
      ok()
    } catch (erreur) { annoncer(MESSAGES_ENTREE[erreur.code] ?? 'Connexion impossible. Réessaie dans un instant.') }
  })
})

const surDonnees = (nom, liste) => changer({
  [nom]: nom === 'vetements' ? liste.map(v => ({ ...v, ...normaliserVetement(v) }))
    : ['tenues', 'essais'].includes(nom) ? liste.filter(t => Array.isArray(t.items)) : liste,
})

async function ouvrir() {
  try { return await ouvrirStock({ surDonnees }) } catch (erreur) {
    if (erreur.code !== 'connexion') throw erreur
    await attendreMotDePasse()
    $('vue').innerHTML = '<p>Ouverture du dressing…</p>'
    return ouvrir()
  }
}

async function demarrer() {
  document.querySelectorAll('[data-icone]').forEach(el => el.insertAdjacentHTML('afterbegin', icone(el.dataset.icone)))
  brancherAffichage(afficher)
  brancherEvenements()
  try {
    const ouvert = await ouvrir()
    fournirStock(ouvert)
    annoncer('')
    studio.retrouverBrouillon()
    changer({ decalage: port.jourDeDepart(lecture()) })
    changer({ pret: true, ia: ouvert.ia })
    lireNotifications()
  } catch (erreur) {
    console.error('ouverture', erreur)
    $('vue').innerHTML = `<div class="vide"><h2>Dressing indisponible</h2><p>${erreur.code === 'non_configure' ? 'Le mot de passe du site n’est pas encore installé.' : 'Vérifie ta connexion, puis recharge la page.'}</p></div>`
    return
  }
  if (etat.ia) avancer()
  if (location.hash === '#choix') jeu.choixDuSoir()
  else tenuesAutomatiques()
}
demarrer()
