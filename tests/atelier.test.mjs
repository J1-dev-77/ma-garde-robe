import test from 'node:test'
import assert from 'node:assert/strict'
import { aFaire } from '../public/js/atelier.js'

test('reprend les images en attente ou abandonnées, jamais celles déjà en cours', () => {
  const maintenant = 10 * 60_000
  const v = [{ id: 'a', rendu: 'attente' }, { id: 'b', rendu: 'encours', renduLe: maintenant - 1000 }, { id: 'c', rendu: 'encours', renduLe: 0 }, { id: 'd', rendu: 'echec' }, { id: 'e', rendu: 'attente' }, { id: 'f' }]
  assert.deepEqual(aFaire(v, new Set(['e']), maintenant).map(x => x.id), ['a', 'c'])
})

test('une création interrompue est reprise à la fin du délai d’abandon', async () => {
  const { prochaineReprise } = await import('../public/js/atelier.js')
  const v = [{ id: 'a', rendu: 'encours', renduLe: 1000 }]
  assert.equal(prochaineReprise(v, new Set(), 61_000), 181_000)
  assert.equal(prochaineReprise(v, new Set(['a']), 61_000), null)
  assert.equal(prochaineReprise([{ id: 'b', rendu: 'fait' }], new Set(), 0), null)
})
