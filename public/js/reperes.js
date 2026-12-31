// Repères de navigation : chaque écran garde sa place, et la catégorie visible reste allumée pendant le défilement.
const MARGE = 24
const FIN_DE_PAGE = 4
let positions = {}
let prevu = false

export const retenir = nom => { if (nom) positions = { ...positions, [nom]: scrollY } }
export const retrouver = nom => scrollTo(0, positions[nom] ?? 0)

const basDeLaBarre = () => document.querySelector('.filtres')?.getBoundingClientRect().bottom ?? 0

export function allerAuRayon(cat) {
  // Saut direct : une animation serait coupée par le défilement du sommaire.
  document.getElementById(`rayon-${cat}`)?.scrollIntoView({ behavior: 'instant', block: 'start' })
  allumerRayon()
}

/** Le dernier rayon dont le haut est passé sous la barre ; tout en bas de page, c'est le dernier. */
export function rayonVisible(hauts, limite, enBas) {
  if (enBas) return hauts.at(-1)?.cat ?? ''
  return hauts.filter(({ haut }) => haut <= limite).at(-1)?.cat ?? hauts[0]?.cat ?? ''
}

export function allumerRayon() {
  const puces = [...document.querySelectorAll('[data-act=rayon]')]
  if (!puces.length) return
  const hauts = [...document.querySelectorAll('.rayon')].map(r => ({ cat: r.dataset.cat, haut: r.getBoundingClientRect().top }))
  const enBas = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - FIN_DE_PAGE
  const actuel = rayonVisible(hauts, basDeLaBarre() + MARGE, enBas)
  for (const puce of puces) {
    const allumee = puce.dataset.cle === actuel
    if (allumee === puce.hasAttribute('aria-current')) continue
    if (!allumee) { puce.removeAttribute('aria-current'); continue }
    puce.setAttribute('aria-current', 'true')
    const rangee = puce.parentElement
    rangee.scrollTo({ left: puce.offsetLeft - (rangee.clientWidth - puce.offsetWidth) / 2, behavior: 'instant' })
  }
}

export function brancherReperes() {
  history.scrollRestoration = 'manual'
  addEventListener('scroll', () => {
    if (prevu) return
    prevu = true
    requestAnimationFrame(() => { prevu = false; allumerRayon() })
  }, { passive: true })
}
