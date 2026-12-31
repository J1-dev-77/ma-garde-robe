// Le geste : la carte suit le doigt ou la souris, puis part à droite (oui) ou à gauche (non). Aussi avec les flèches du clavier.
const SEUIL = 90 // px pour décider
const SEUIL_VITE = 30 // un petit geste rapide suffit
const VITESSE = 0.5 // px par ms
const DUREE_VOL = 220
const calme = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let geste = null
let enVol = false
export const carteEnVol = () => enVol

const carteActive = () => document.querySelector('.carte-jeu.active')

function placer(carte, x) {
  carte.style.transform = `translateX(${x}px) rotate(${x / 22}deg)`
  carte.style.setProperty('--oui', Math.max(0, Math.min(1, x / SEUIL)))
  carte.style.setProperty('--non', Math.max(0, Math.min(1, -x / SEUIL)))
}

const lacher = carte => { carte.classList.remove('tenue'); carte.removeAttribute('style') }

/** Fait partir la carte, puis transmet la réponse. */
export async function envoyerCarte(garde, repondre) {
  const carte = carteActive()
  if (!carte || enVol) return
  enVol = true
  try {
    if (!calme()) {
      carte.classList.remove('tenue')
      placer(carte, (garde ? 1 : -1) * (innerWidth / 2 + carte.offsetWidth))
      await new Promise(ok => setTimeout(ok, DUREE_VOL))
    }
    await repondre(garde)
  } finally {
    enVol = false
    if (carte.isConnected) lacher(carte)
  }
}

function finir(ev, repondre) {
  if (!geste || ev.pointerId !== geste.id) return
  const { carte, x, debut } = geste
  const dx = ev.clientX - x
  const vite = Math.abs(dx) > SEUIL_VITE && Math.abs(dx) / Math.max(1, ev.timeStamp - debut) > VITESSE
  geste = null
  if (ev.type === 'pointerup' && (Math.abs(dx) > SEUIL || vite)) envoyerCarte(dx > 0, repondre)
  else lacher(carte)
}

export function brancherGlisser(zone, repondre) {
  zone.addEventListener('pointerdown', ev => {
    const carte = ev.target.closest('.carte-jeu.active')
    if (!carte || enVol || geste || ev.button !== 0) return
    geste = { carte, id: ev.pointerId, x: ev.clientX, debut: ev.timeStamp }
    carte.setPointerCapture(ev.pointerId)
    carte.classList.add('tenue')
  })
  zone.addEventListener('pointermove', ev => { if (geste?.id === ev.pointerId) placer(geste.carte, ev.clientX - geste.x) })
  for (const fin of ['pointerup', 'pointercancel']) zone.addEventListener(fin, ev => finir(ev, repondre))
  document.addEventListener('keydown', ev => {
    if (!['ArrowLeft', 'ArrowRight'].includes(ev.key) || ev.repeat || !carteActive() || ev.target.closest('input, textarea, select, dialog')) return
    ev.preventDefault()
    envoyerCarte(ev.key === 'ArrowRight', repondre)
  })
}
