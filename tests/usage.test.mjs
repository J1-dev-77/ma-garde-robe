import test from 'node:test'
import assert from 'node:assert/strict'
import { dernierPort, signature, sansPiece } from '../public/js/moteur.js'
import { apprendre, completerPlan, completerProfil, composerSansIA } from '../public/js/regles.js'
import { jourDeDepart, piecesOubliees, tenueALaver } from '../public/js/port.js'

const piece = (id, cat, chaleur = 2, formalite = 2, couleur = 'noir') => ({ id, nom: id, cat, couleurs: [couleur], chaleur, formalite, dispo: true, tags: [] })
const DRESSING = [
  piece('chemise', 'haut', 2, 3, 'blanc'), piece('tshirt', 'haut', 1), piece('polo', 'haut', 1, 2, 'bleu'),
  piece('jean', 'bas', 3, 1), piece('chino', 'bas', 2, 3, 'beige'), piece('pull', 'maille', 3), piece('gros', 'maille', 5),
  piece('bateau', 'chaussures', 3, 3), piece('baskets', 'chaussures', 3, 1), piece('manteau', 'veste', 5, 3), piece('denim', 'veste', 3, 1, 'denim'),
]
const DATE = '2026-12-31'
const profil = completerProfil()
const contexte = (plus = {}) => ({ vetements: DRESSING, meteo: { min: 9, max: 13, pluie: 0, vent: 0 }, profil, plan: completerPlan({ occasion: 'quotidien' }, profil, DATE), date: DATE, ...plus })
const chaleur = items => items.reduce((s, id) => { const v = DRESSING.find(x => x.id === id); return s + (['haut', 'maille', 'veste'].includes(v.cat) ? v.chaleur : 0) }, 0)
const refus = (plus) => ({ items: ['tshirt', 'jean', 'baskets'], date: DATE, occasion: 'quotidien', cree: 1, ...plus })

test('une tenue seulement proposée ne compte pas comme portée', () => {
  const proposee = { date: '2026-12-30', items: ['jean'], propositions: [{ items: ['jean'] }] }
  assert.equal(dernierPort('jean', [proposee], DATE), null)
  assert.equal(dernierPort('jean', [{ ...proposee, porteeLe: 5 }], DATE), 1)
})

test('une tenue portée n’est pas reproposée à l’identique pendant deux semaines', () => {
  const [premiere] = composerSansIA(contexte(), 1)
  const historique = [{ date: '2026-12-20', items: premiere.items, propositions: [premiere], porteeLe: 1 }]
  assert.ok(composerSansIA(contexte({ historique }), 5).every(p => signature(p.items) !== signature(premiere.items)))
})

test('« trop chaud » allège la suite, « pas assez chaud » la réchauffe', () => {
  const moyenne = r => { const l = composerSansIA(contexte({ refus: r }), 5); return l.reduce((s, p) => s + chaleur(p.items), 0) / l.length }
  const normale = moyenne([])
  assert.ok(moyenne([refus({ raison: 'chaud' })]) < normale)
  assert.ok(moyenne([refus({ raison: 'froid' })]) > normale)
})

test('les retours pèsent moins les autres jours, restent bornés et le style dépend de l’occasion', () => {
  const lot = Array.from({ length: 30 }, () => refus({ raison: 'chaud', date: '2026-12-20' }))
  assert.equal(apprendre(lot, DATE, 'quotidien').ecartChaleur, 5)
  assert.equal(apprendre([lot[0]], DATE, 'quotidien').ecartChaleur, 1)
  assert.equal(apprendre([refus({ raison: 'habille' })], DATE, 'travail').ecartStyle, 0)
  assert.equal(apprendre([refus({ raison: 'habille' })], DATE, 'quotidien').ecartStyle, -1)
  assert.equal(apprendre([refus({ raison: 'chaud', date: '2026-08-01' })], DATE, 'quotidien').ecartChaleur, 0)
})

test('refuser une pièce ou deux couleurs les fait reculer', () => {
  const premiere = r => composerSansIA(contexte({ refus: r }), 1)[0].items
  const [bas] = premiere([]).filter(id => ['jean', 'chino'].includes(id))
  assert.ok(!premiere([refus({ raison: 'piece', piece: bas })]).includes(bas))
  assert.equal(apprendre([refus({ raison: 'couleurs', paire: 'noir+noir' })], DATE).pairesRefusees.get('noir+noir'), 1)
})

test('les tenues autour d’une pièce la contiennent toutes', () => {
  const lot = composerSansIA(contexte(), 5, ['denim'])
  assert.equal(lot.length, 5)
  assert.ok(lot.every(p => p.items.includes('denim')))
})

test('sept jours de suite changent de tenue et font tourner les pièces', () => {
  let prevues = []
  for (let j = 1; j <= 7; j++) {
    const date = `2027-01-0${j}`
    const [p] = composerSansIA(contexte({ date, prevues }), 1)
    prevues = [...prevues, { date, items: p.items }]
  }
  assert.equal(new Set(prevues.map(p => signature(p.items))).size, 7)
  assert.equal(new Set(prevues.flatMap(p => p.items).filter(id => ['chemise', 'tshirt', 'polo'].includes(id))).size, 3)
  assert.ok(prevues.every((p, i) => !i || !p.items.some(id => ['chemise', 'tshirt', 'polo'].includes(id) && prevues[i - 1].items.includes(id))))
})

test('le lavage est demandé le soir même ou après, une seule fois', () => {
  const t = { id: DATE, date: DATE, items: ['tshirt'], propositions: [], porteeLe: 1 }
  assert.equal(tenueALaver({ tenues: [t], aujourdhui: DATE, heure: 10 }), undefined)
  assert.equal(tenueALaver({ tenues: [t], aujourdhui: DATE, heure: 19 }), t)
  assert.equal(tenueALaver({ tenues: [t], aujourdhui: '2027-01-01', heure: 8 }), t)
  assert.equal(tenueALaver({ tenues: [{ ...t, lavageVu: true }], aujourdhui: DATE, heure: 19 }), undefined)
})

test('le matin s’ouvre sur la tenue du jour, le soir sur demain', () => {
  const tenues = [{ id: DATE }]
  assert.equal(jourDeDepart({ tenues, aujourdhui: DATE, heure: 8 }), 0)
  assert.equal(jourDeDepart({ tenues, aujourdhui: DATE, heure: 21 }), 1)
  assert.equal(jourDeDepart({ tenues: [{ id: DATE, porteeLe: 3 }], aujourdhui: DATE, heure: 8 }), 1)
  assert.equal(jourDeDepart({ tenues: [], aujourdhui: DATE, heure: 8 }), 1)
})

test('les pièces qui dorment n’apparaissent qu’après cinq tenues portées', () => {
  const portees = [26, 27, 28, 29, 30].map(j => ({ date: `2026-12-${j}`, items: ['tshirt', 'jean', 'baskets'], propositions: [], porteeLe: 1 }))
  assert.deepEqual(piecesOubliees({ vetements: DRESSING, tenues: portees.slice(1), aujourdhui: DATE }), [])
  const noms = piecesOubliees({ vetements: DRESSING, tenues: portees, aujourdhui: DATE }).map(v => v.id)
  assert.ok(noms.includes('denim') && !noms.includes('jean'))
})

test('par grand froid, « pas assez chaud » ne ramène jamais plus léger que la tenue refusée', () => {
  const froid = { meteo: { min: 2, max: 6, pluie: 0, vent: 0 } }
  const [premiere] = composerSansIA(contexte(froid), 1)
  const retour = refus({ raison: 'froid', items: premiere.items })
  const [suite] = composerSansIA(contexte({ ...froid, refus: [retour], exclues: [signature(premiere.items)] }), 1)
  assert.ok(chaleur(suite.items) >= chaleur(premiere.items), `${premiere.items} puis ${suite.items}`)
})

test('supprimer une pièce retire les idées qui l’utilisaient, sans toucher aux autres', () => {
  const [a, b] = [{ items: ['h', 'b1', 'c'] }, { items: ['h', 'b2', 'c'] }]
  const tenue = { items: a.items, choix: 0, choisieLe: 1, propositions: [a, b] }
  assert.deepEqual(sansPiece(tenue, 'b1'), { propositions: [b], choix: 0, items: b.items, choisieLe: null })
  assert.deepEqual(sansPiece({ ...tenue, choix: 1, items: b.items }, 'b1'), { propositions: [b], choix: 0, items: b.items })
  assert.equal(sansPiece(tenue, 'h'), null)
})
