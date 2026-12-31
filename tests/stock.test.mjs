import test from 'node:test'
import assert from 'node:assert/strict'
import { ouvrirStock } from '../public/js/stock.js'

test('un vêtement ajouté pendant un rechargement reste en mémoire', async () => {
  // Arrange : un serveur dont la lecture répond avec les données du moment où elle a commencé
  const base = {}
  let retard = 0
  globalThis.fetch = async (url, { method = 'GET', body } = {}) => {
    if (method === 'PUT') { base[url.split('/').pop()] = JSON.parse(body); return Response.json({ ok: true }) }
    const documents = Object.entries(base).map(([id, donnees]) => ({ collection: 'vetements', id, donnees }))
    await new Promise(r => setTimeout(r, retard))
    return Response.json({ ia: true, documents })
  }
  let vus = []
  const stock = await ouvrirStock({ surDonnees: (nom, liste) => { if (nom === 'vetements') vus = liste } })
  retard = 30
  // Act
  const lecture = stock.recharger()
  const { id } = await stock.ajouter('vetements', { nom: 'Pull' })
  await lecture
  // Assert
  assert.deepEqual(vus, [{ nom: 'Pull', id }])
})
