// Le choix du soir, comme un jeu : on garde ou on écarte chaque idée, puis les idées gardées s'affrontent deux par deux.
// Fonctions pures : une partie n'est jamais modifiée, chaque geste en renvoie une nouvelle.
import { signature } from './moteur.js'

export const cleDe = carte => signature(carte.items)

/** @returns {{date: string, cartes: object[], avis: boolean[], gagnantes: object[]}} */
export const commencer = (date, cartes) => ({ date, cartes, avis: [], gagnantes: [] })

export const gardees = ({ cartes, avis }) => cartes.filter((_, i) => avis[i])
export const ecartees = ({ cartes, avis }) => cartes.filter((_, i) => avis[i] === false)

/** Où en est la partie : « tri » (garder ou non), « duel », « vide » (rien gardé) ou « fini ». */
export function etape(partie) {
  const { cartes, avis, gagnantes } = partie
  if (avis.length < cartes.length) return { type: 'tri', carte: cartes[avis.length], suivante: cartes[avis.length + 1], numero: avis.length + 1, total: cartes.length }
  const lice = gardees(partie)
  if (!lice.length) return { type: 'vide' }
  // La gagnante reste en jeu et affronte la suivante.
  const tenante = gagnantes.at(-1) ?? lice[0]
  const rivale = lice[gagnantes.length + 1]
  return rivale ? { type: 'duel', tenante, rivale, numero: gagnantes.length + 1, total: lice.length - 1 } : { type: 'fini', gagnante: tenante }
}

export const trancher = (partie, garde) => (etape(partie).type === 'tri' ? { ...partie, avis: [...partie.avis, Boolean(garde)] } : partie)

export function departager(partie, cle) {
  const { type, tenante, rivale } = etape(partie)
  const choisie = type === 'duel' && [tenante, rivale].find(c => cleDe(c) === cle)
  return choisie ? { ...partie, gagnantes: [...partie.gagnantes, choisie] } : partie
}

export const revenir = partie => (partie.gagnantes.length
  ? { ...partie, gagnantes: partie.gagnantes.slice(0, -1) } : { ...partie, avis: partie.avis.slice(0, -1) })
