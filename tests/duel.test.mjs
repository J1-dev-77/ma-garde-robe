import test from 'node:test'
import assert from 'node:assert/strict'
import { cleDe, commencer, departager, ecartees, etape, gardees, revenir, trancher } from '../public/js/duel.js'

const cartes = ['a', 'b', 'c', 'd', 'e'].map(x => ({ items: [x, 'bas'], titre: x }))
const trier = avis => avis.reduce(trancher, commencer('2026-12-31', cartes))

test('chaque idée passe une fois, puis les gardées s’affrontent', () => {
  let p = trier([true, false, true, false, true])
  assert.deepEqual([gardees(p).map(c => c.titre), ecartees(p).map(c => c.titre)], [['a', 'c', 'e'], ['b', 'd']])
  assert.deepEqual([etape(p).tenante.titre, etape(p).rivale.titre, etape(p).total], ['a', 'c', 2])
  p = departager(p, cleDe(cartes[2]))
  assert.deepEqual([etape(p).tenante.titre, etape(p).rivale.titre], ['c', 'e'])
  assert.deepEqual(etape(departager(p, cleDe(cartes[2]))), { type: 'fini', gagnante: cartes[2] })
})

test('une seule gardée gagne sans duel, aucune gardée le dit', () => {
  assert.equal(etape(trier([false, false, false, true, false])).gagnante.titre, 'd')
  assert.equal(etape(trier([false, false, false, false, false])).type, 'vide')
})

test('on peut revenir en arrière, du duel jusqu’à la première carte', () => {
  const p = departager(trier([true, true, false, false, false]), cleDe(cartes[1]))
  assert.equal(etape(revenir(p)).type, 'duel')
  assert.equal(etape(revenir(revenir(p))).carte.titre, 'e')
  assert.equal(etape(revenir(commencer('x', cartes))).numero, 1)
})

test('un geste hors de propos ne change rien', () => {
  const debut = commencer('x', cartes)
  assert.equal(departager(debut, cleDe(cartes[0])), debut)
  const duel = trier([true, true, false, false, false])
  assert.equal(trancher(duel, true), duel)
  assert.equal(departager(duel, 'inconnue'), duel)
})
