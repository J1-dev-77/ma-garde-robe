import test from 'node:test'
import assert from 'node:assert/strict'
import { proposerTenues, signature } from '../public/js/moteur.js'
import { comprendre } from '../public/js/demande.js'

const piece = (id, cat, chaleur, formalite = 2) => ({ id, nom: id, cat, couleurs: ['noir'], chaleur, formalite, dispo: true, tags: [] })
const DRESSING = [
  piece('chemise', 'haut', 2, 3), piece('tshirt', 'haut', 1), piece('polo', 'haut', 1),
  piece('jean', 'bas', 3), piece('chino', 'bas', 2, 3), piece('pull', 'maille', 3), piece('gilet', 'maille', 3),
  piece('bateau', 'chaussures', 3), piece('baskets', 'chaussures', 3, 1),
  piece('manteau', 'veste', 5, 3), { ...piece('softshell', 'veste', 4), pluie: true }, piece('denim', 'veste', 3), { ...piece('kway', 'veste', 3, 1), pluie: true },
]
const vestes = tenues => tenues.map(t => t.find(id => ['manteau', 'softshell', 'denim', 'kway'].includes(id))).filter(Boolean)
const proposer = (meteo, plus = {}) => proposerTenues(DRESSING, { date: '2026-12-31', occasion: 'travail', meteo: { pluie: 0, vent: 0, ...meteo }, ...plus }, 5)

test('par temps froid, toutes les vestes passent avant qu’une revienne', () => {
  const prises = vestes(proposer({ min: 6, max: 9, pluie: 58 }))
  assert.equal(new Set(prises.slice(0, 4)).size, 4)
})

test('une veste légère reste possible vers 20 °C, aucune à 26 °C', () => {
  assert.ok(vestes(proposer({ min: 18, max: 21 })).length > 0)
  assert.equal(vestes(proposer({ min: 26, max: 26 })).length, 0)
})

test('une pièce proposée ces derniers jours laisse passer celles qu’on n’a pas vues', () => {
  const froid = { min: 4, max: 7 }
  const [premiere] = vestes(proposer(froid))
  const historique = [28, 29, 30].map(j => ({ date: `2026-12-${j}`, items: [], portee: false, propositions: [{ items: [premiere, 'jean', 'tshirt', 'baskets'] }] }))
  assert.notEqual(vestes(proposer(froid, { historique }))[0], premiere)
})

test('demander d’autres idées ne redonne jamais les mêmes', () => {
  const lot = proposer({ min: 6, max: 9 })
  const suite = proposer({ min: 6, max: 9 }, { exclues: lot.map(signature) })
  assert.ok(suite.every(t => !lot.some(u => signature(u) === signature(t))))
})

test('« il fait beau » parle du ciel, « être frais » de la tenue', () => {
  const d = comprendre('je veux être frais demain dans la rue. il fait beau et chaud')
  assert.deepEqual([d.occasion, d.soin, d.pluie, d.temperature.max], ['quotidien', true, 0, 26])
  assert.equal(comprendre('il fait beau').soin, false)
  assert.equal(comprendre('je veux être beau').pluie, null)
  assert.equal(comprendre('il fait froid dehors').occasion, undefined)
})
