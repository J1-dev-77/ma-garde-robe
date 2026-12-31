import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ajouterJours, cleDate, composer, dernierPort, manques, normaliserMeteo,
  normaliserVetement, proposerTenues, ressenti, signature, validerTenue,
} from '../public/js/moteur.js'

const v = (id, cat, plus = {}) => ({
  id, nom: id, cat, couleurs: ['noir'], chaleur: 2, formalite: 2,
  pluie: false, sport: false, motif: false, dispo: true, ...plus,
})

const GARDE_ROBE = [
  v('tshirt', 'haut', { chaleur: 1 }),
  v('chemise', 'haut', { formalite: 4, couleurs: ['blanc'] }),
  v('maillot', 'haut', { sport: true, formalite: 1, chaleur: 1 }),
  v('pull', 'maille', { chaleur: 4 }),
  v('manteau', 'veste', { chaleur: 5, formalite: 3 }),
  v('impermeable', 'veste', { chaleur: 2, pluie: true }),
  v('jean', 'bas', { couleurs: ['denim'] }),
  v('costume', 'bas', { formalite: 5, couleurs: ['marine'] }),
  v('short', 'bas', { sport: true, formalite: 1, chaleur: 1 }),
  v('baskets', 'chaussures'),
  v('derbies', 'chaussures', { formalite: 5 }),
  v('running', 'chaussures', { sport: true, formalite: 1 }),
  v('echarpe', 'accessoire', { chaleur: 4 }),
]
const FROID = { min: 0, max: 4, pluie: 10, vent: 10 }
const CHAUD = { min: 21, max: 31, pluie: 0, vent: 5 }
const ctx = (plus = {}) => ({ meteo: FROID, occasion: 'quotidien', date: '2026-12-31', historique: [], ...plus })

test('les dates restent locales et passent les fins d’année', () => {
  assert.equal(cleDate(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
  assert.equal(ajouterJours('2026-12-31', 1), '2027-01-01')
  assert.equal(ajouterJours('2027-03-28', -1), '2027-03-27')
})

test('signale les catégories manquantes', () => {
  assert.deepEqual(manques([]), ['haut', 'bas', 'chaussures'])
  assert.deepEqual(manques([v('robe', 'piece'), v('b', 'chaussures')]), [])
  assert.deepEqual(manques([v('h', 'haut'), v('b', 'bas', { dispo: false }), v('c', 'chaussures')]), ['bas'])
})

test('par grand froid, ajoute un manteau et une couche chaude', () => {
  const t = composer(GARDE_ROBE, ctx())
  assert.ok(t.ids.includes('manteau'), t.ids.join())
  assert.ok(t.ids.includes('pull'), t.ids.join())
  assert.ok(t.ids.includes('echarpe'), t.ids.join())
})

test('par forte chaleur, pas de manteau, de pull ni d’écharpe', () => {
  const { ids } = composer(GARDE_ROBE, ctx({ meteo: CHAUD }))
  for (const id of ['manteau', 'pull', 'echarpe', 'impermeable']) assert.ok(!ids.includes(id), ids.join())
})

test('sous la pluie en mi-saison, choisit la veste imperméable', () => {
  const { ids } = composer(GARDE_ROBE, ctx({ meteo: { min: 11, max: 16, pluie: 90, vent: 20 } }))
  assert.ok(ids.includes('impermeable'), ids.join())
})

test('respecte l’occasion', () => {
  const chic = composer(GARDE_ROBE, ctx({ occasion: 'ceremonie' })).ids
  assert.ok(chic.includes('chemise') && chic.includes('costume') && chic.includes('derbies'), chic.join())
  const sport = composer(GARDE_ROBE, ctx({ occasion: 'sport', meteo: CHAUD })).ids
  assert.deepEqual([...sport].sort(), ['maillot', 'running', 'short'])
})

test('n’utilise jamais un vêtement au lavage', () => {
  const linge = GARDE_ROBE.map(x => (x.id === 'jean' ? { ...x, dispo: false } : x))
  assert.ok(!composer(linge, ctx()).ids.includes('jean'))
})

test('évite le haut porté la veille', () => {
  const deux = [v('a', 'haut'), v('b', 'haut'), v('jean', 'bas'), v('c', 'chaussures')]
  const historique = [{ date: '2026-12-30', items: ['a', 'jean', 'c'] }]
  assert.ok(composer(deux, ctx({ historique, meteo: CHAUD })).ids.includes('b'))
})

test('« une autre » ne repropose pas une tenue exclue, puis renvoie null', () => {
  const mini = [v('a', 'haut'), v('b', 'haut'), v('jean', 'bas'), v('c', 'chaussures')]
  const t1 = composer(mini, ctx())
  const t2 = composer(mini, ctx({ exclues: [signature(t1.ids)] }))
  assert.notEqual(signature(t1.ids), signature(t2.ids))
  assert.equal(composer(mini, ctx({ exclues: [t1, t2].map(t => signature(t.ids)) })), null)
})

test('garde-robe incomplète ou sans météo', () => {
  assert.equal(composer([v('a', 'haut')], ctx()), null)
  assert.ok(composer(GARDE_ROBE, ctx({ meteo: null })).ids.length >= 3)
})

test('reste rapide avec 300 vêtements', () => {
  const cats = ['haut', 'maille', 'veste', 'bas', 'chaussures', 'accessoire']
  const gros = Array.from({ length: 300 }, (_, i) => v('x' + i, cats[i % 6], { chaleur: 1 + (i % 5) }))
  const debut = performance.now()
  assert.ok(composer(gros, ctx()))
  assert.ok(performance.now() - debut < 500)
})

test('valide la réponse de Claude', () => {
  assert.deepEqual(validerTenue(['tshirt', 'jean', 'baskets', 'inconnu'], GARDE_ROBE), ['tshirt', 'jean', 'baskets'])
  assert.equal(validerTenue(['tshirt', 'baskets'], GARDE_ROBE), null)
  assert.equal(validerTenue('tshirt', GARDE_ROBE), null)
  assert.deepEqual(validerTenue(['tshirt', 'chemise', 'jean', 'baskets', 'derbies'], GARDE_ROBE), ['tshirt', 'jean', 'baskets'])
})

test('nettoie les étiquettes et la météo venues de l’extérieur', () => {
  const x = normaliserVetement({ nom: '  ' + 'a'.repeat(200), cat: 'pirate', couleurs: ['noir', 'zzz'], chaleur: 99, formalite: 'x' })
  assert.equal(x.nom.length, 60)
  assert.equal(x.cat, 'haut')
  assert.deepEqual(x.couleurs, ['noir'])
  assert.equal(x.chaleur, 5)
  assert.equal(x.formalite, 2)
  assert.equal(normaliserMeteo({ min: null, max: 10 }), null)
  assert.equal(normaliserMeteo({ min: 5, max: 400 }), null)
  assert.deepEqual(normaliserMeteo({ min: 12, max: 5, pluie: 150 }), { min: 5, max: 12, pluie: 100, vent: 0, resume: '' })
})

test('ressenti et dernier port', () => {
  assert.ok(ressenti(FROID, 1) < ressenti(FROID, 0))
  const h = [{ date: '2026-12-20', items: ['a'] }, { date: '2026-12-28', items: ['a'], portee: false }]
  assert.equal(dernierPort('a', h, '2026-12-31'), 11)
  assert.equal(dernierPort('z', h, '2026-12-31'), null)
})

test('propose plusieurs tenues différentes et complètes', () => {
  const t = proposerTenues(GARDE_ROBE, ctx(), 4)
  assert.equal(t.length, 4)
  assert.equal(new Set(t.map(signature)).size, 4)
  for (const ids of t) assert.deepEqual(validerTenue(ids, GARDE_ROBE), ids)
  assert.ok(new Set(t.flat().filter(id => ['tshirt', 'chemise'].includes(id))).size > 1, 'les hauts varient')
})

test('construit autour des pièces imposées, même hors saison', () => {
  for (const ids of proposerTenues(GARDE_ROBE, ctx({ meteo: CHAUD }), 3, ['pull', 'costume'])) {
    assert.ok(ids.includes('pull') && ids.includes('costume'), ids.join())
  }
  const avecRobe = [...GARDE_ROBE, v('robe', 'piece')]
  assert.ok(proposerTenues(avecRobe, ctx(), 2, ['robe']).every(ids => ids.includes('robe') && !ids.includes('jean')))
})

test('ne propose rien si la garde-robe est incomplète', () => {
  assert.deepEqual(proposerTenues([v('a', 'haut')], ctx(), 5), [])
})

test('par temps froid, une tenue refusée avec écharpe n’est pas reproposée en premier', () => {
  const premiere = composer(GARDE_ROBE, ctx()).ids
  assert.ok(premiere.includes('echarpe'))
  assert.notEqual(signature(composer(GARDE_ROBE, ctx({ refus: [premiere] })).ids), signature(premiere))
})

test('ne propose rien plutôt que d’oublier une pièce imposée', () => {
  const sale = GARDE_ROBE.map(x => (x.id === 'chemise' ? { ...x, dispo: false } : x))
  assert.deepEqual(proposerTenues(sale, ctx(), 3, ['chemise']), [])
  assert.deepEqual(proposerTenues(GARDE_ROBE, ctx(), 3, ['chemise', 'tshirt']), [])
})

test('une nouvelle série change vraiment de pièces par rapport à celle déjà vue', () => {
  const piece = (id, cat, chaleur) => ({ id, cat, nom: id, couleurs: ['noir'], chaleur, formalite: 2 })
  const pieces = ['a', 'b', 'c'].flatMap(x => [piece(`h${x}`, 'haut', 2), piece(`b${x}`, 'bas', 2), piece(`c${x}`, 'chaussures', 2), piece(`v${x}`, 'veste', 3)])
  const contexte = { date: '2026-12-31', occasion: 'quotidien', meteo: { min: 6, max: 9, pluie: 0, vent: 0 }, historique: [] }
  const [premiere] = proposerTenues(pieces, contexte, 1)
  const [suivante] = proposerTenues(pieces, { ...contexte, exclues: [signature(premiere)] }, 1)
  assert.equal(suivante.filter(id => premiere.includes(id)).length, 0)
})

test('le couvre-chef est une option : jamais imposé, choisi selon le froid, l’occasion et les couleurs', () => {
  const base = [v('h', 'haut'), v('b', 'bas'), v('c', 'chaussures')]
  const bonnet = v('bonnet', 'accessoire', { chaleur: 4 })
  const casquette = v('casquette', 'accessoire', { chaleur: 1 })
  const tenue = (accessoires, plus) => composer([...base, ...accessoires], { date: '2026-12-31', occasion: 'quotidien', meteo: { min: 6, max: 9, pluie: 0, vent: 0 }, ...plus }).ids
  const gel = { min: -4, max: 1, pluie: 0, vent: 0 }
  assert.ok(tenue([bonnet], { meteo: gel, occasion: 'travail' }).includes('bonnet'))
  assert.ok(!tenue([bonnet], { occasion: 'travail' }).includes('bonnet'))
  assert.ok(!tenue([casquette], { occasion: 'soiree' }).includes('casquette'))
  assert.ok(tenue([casquette]).includes('casquette'))
  assert.ok(!tenue([casquette], { montrees: new Map([['casquette', 1]]) }).includes('casquette'))
  assert.ok(!tenue([v('rouge', 'accessoire', { chaleur: 1, couleurs: ['rouge'] })]).includes('rouge'))
})
