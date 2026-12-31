import test from 'node:test'
import assert from 'node:assert/strict'
import { lireEnvies } from '../public/js/envies.js'
import { avecPiece, placeDe, proposerTenues, validerTenue } from '../public/js/moteur.js'

const v = (id, cat, nom, couleurs = ['noir'], tags = []) => ({ id, cat, nom, couleurs, tags, chaleur: 2, formalite: 2 })
const D = [
  v('cn', 'accessoire', 'Casquette noire NY'), v('cb', 'accessoire', 'Casquette Boston', ['marine', 'rouge']), v('bo', 'accessoire', 'Bonnet bleu', ['bleu']),
  v('ec', 'accessoire', 'Écharpe en laine', ['gris']), v('ga', 'accessoire', 'Gants'), v('ce', 'accessoire', 'Ceinture'),
  v('je', 'bas', 'Jean large', ['gris']), v('pa', 'bas', 'Pantalon noir'), v('pu', 'maille', 'Pull uni', ['bleu']), v('pe', 'maille', 'Pull écru', ['beige']),
  v('ch', 'haut', 'Chemise rayée', ['marine', 'blanc']), v('ts', 'haut', 'T-shirt', ['noir']), v('ba', 'chaussures', 'Baskets basses', ['noir']),
]
const ids = s => [...s].sort()

test('comprend les pièces voulues et refusées, avec leur couleur', () => {
  const r = lireEnvies({ note: 'Je veux ma casquette noire avec un jean, sans pull' }, D)
  assert.deepEqual(ids(r.voulues), ['cn', 'je'])
  assert.deepEqual(ids(r.exclues), ['pe', 'pu'])
})
test('« pas de jean mais un pull bleu »', () => {
  const r = lireEnvies({ note: 'pas de jean mais un pull bleu' }, D)
  assert.deepEqual([ids(r.voulues), ids(r.exclues)], [['pu'], ['je']])
})
test('une phrase sur la météo ou l’occasion ne vise aucune pièce', () => {
  const r = lireEnvies({ note: 'demain il fait 12 degrés, pas de pluie, je veux être beau au travail' }, D)
  assert.deepEqual([r.voulues.size, r.exclues.size, r.gouts.size], [0, 0, 0])
})
test('« pas de total look noir » n’interdit pas les pièces noires', () => {
  assert.equal(lireEnvies({ note: 'pas de total look noir', eviter: 'Pas de total look noir' }, D).exclues.size, 0)
})
test('un seul couvre-chef, mais une écharpe et des gants en plus', () => {
  const pieces = ['cn', 'ec', 'ga', 'bo'].map(id => D.find(x => x.id === id)).reduce(avecPiece, [])
  assert.deepEqual(pieces.map(x => x.id), ['ec', 'ga', 'bo'])
  assert.equal(placeDe(D[0]), placeDe(D[2]))
  assert.deepEqual(validerTenue(['ts', 'je', 'ba', 'cn', 'cb', 'bo', 'ec', 'ga', 'ce'], D), ['ts', 'je', 'ba', 'cn', 'ec', 'ga'])
})
test('la casquette demandée est portée, sans en ajouter une autre', () => {
  const { gouts, voulues } = lireEnvies({ note: 'avec ma casquette noire' }, D)
  const contexte = { date: '2026-12-31', occasion: 'travail', meteo: { min: 6, max: 9, pluie: 0, vent: 0 }, historique: [], gouts, voulues }
  for (const t of proposerTenues(D, contexte, 3)) assert.deepEqual(t.filter(id => ['cn', 'cb', 'bo'].includes(id)), ['cn'])
})
test('le goût appris : deux pièces gardées ensemble reviennent ensemble', () => {
  const contexte = { date: '2026-12-31', occasion: 'quotidien', meteo: { min: 16, max: 19, pluie: 0, vent: 0 }, historique: [] }
  const base = D.filter(x => ['ch', 'ts', 'je', 'pa', 'ba'].includes(x.id))
  for (const paire of [['ch', 'pa'], ['ts', 'je'], ['ts', 'pa'], ['ch', 'je']]) {
    const [t] = proposerTenues(base, { ...contexte, coeurs: [[...paire, 'disparue'], [...paire, 'autre']] }, 1)
    assert.ok(paire.every(id => t.includes(id)), paire.join())
  }
})
test('« un jean » vise le jean, pas la veste en jean', () => {
  const r = lireEnvies({ note: 'avec un jean' }, [...D, v('vj', 'veste', 'Veste en jean', ['bleu'])])
  assert.deepEqual(ids(r.voulues), ['je'])
})

test('« pas mon jean » refuse le jean, « plus de jean » sans « ne » le demande', () => {
  for (const [note, voulues, exclues] of [
    ['je ne veux pas mettre mon jean', [], ['je']], ['pas mon jean', [], ['je']], ['pas le pull', [], ['pe', 'pu']], ['je ne veux pas porter de pull', [], ['pe', 'pu']],
    ['je ne veux plus de jean', [], ['je']], ['je veux plus de jean', ['je'], []], ['avec mon jean mais pas ma casquette noire', ['je'], ['cn']],
    ['pourquoi pas mon jean', ['je'], []], ['n’importe quoi sauf le jean', [], ['je']],
    ['sans mon jean et mon pull', [], ['je', 'pe', 'pu']], ['sans pull et mon jean', ['je'], ['pe', 'pu']], ['pas mon jean et je veux un pull bleu', ['pu'], ['je']],
  ]) { const r = lireEnvies({ note }, D); assert.deepEqual([ids(r.voulues), ids(r.exclues)], [voulues, exclues], note) }
})
