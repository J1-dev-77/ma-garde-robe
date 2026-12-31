import test from 'node:test'
import assert from 'node:assert/strict'
import { comprendreVoyage } from '../public/js/demande.js'
import { limitesValise, preparerValise } from '../public/js/valise.js'
import { chercherMeteos } from '../public/js/meteo.js'

const piece = (id, cat, chaleur = 2, plus = {}) => ({ id, nom: id, cat, couleurs: ['noir'], chaleur, formalite: 2, dispo: true, tags: [], ...plus })
const DRESSING = [
  ...['h1', 'h2', 'h3', 'h4', 'h5'].map(id => piece(id, 'haut')), ...['b1', 'b2', 'b3', 'b4'].map(id => piece(id, 'bas')),
  ...['m1', 'm2', 'm3'].map(id => piece(id, 'maille', 3)), ...['c1', 'c2', 'c3'].map(id => piece(id, 'chaussures', 3)),
  piece('laine', 'veste', 4), piece('kway', 'veste', 3, { pluie: true }),
]
const jours = (n, meteo) => Array.from({ length: n }, (_, i) => ({ date: `2027-01-${String(i + 1).padStart(2, '0')}`, meteo }))
const parCat = (pieces, cat) => pieces.filter(id => DRESSING.find(v => v.id === id).cat === cat).length

test('« 4 jours à Lisbonne » est un voyage, une journée de travail non', () => {
  assert.deepEqual(comprendreVoyage('4 jours à Lisbonne'), { destination: 'Lisbonne', duree: 4, dans: 1 })
  assert.deepEqual(comprendreVoyage('je pars aujourd’hui deux semaines au Cap Ferret'), { destination: 'Cap Ferret', duree: 14, dans: 0 })
  assert.deepEqual(comprendreVoyage('week-end à Aix en Provence', 3), { destination: 'Aix en Provence', duree: 2, dans: 3 })
  assert.equal(comprendreVoyage('Une semaine à La Rochelle').destination, 'La Rochelle')
  assert.deepEqual(comprendreVoyage('4 jours à lisbonne'), { destination: 'Lisbonne', duree: 4, dans: 1 })
  assert.equal(comprendreVoyage('une semaine à la rochelle').destination, 'La rochelle')
  assert.equal(comprendreVoyage('3 jours à new york demain').destination, 'New york')
  for (const t of ['Je veux être beau au travail, 12 degrés', 'demain je vais à Paris', '2 jours au bureau', 'il fait 4 degrés à Lyon', '2 jours à la maison', '3 jours en réunion']) assert.equal(comprendreVoyage(t), null)
})

test('la valise reste petite, change de haut chaque jour et respecte ses limites', () => {
  const { tenues, pieces } = preparerValise(DRESSING, jours(5, { min: 6, max: 10, pluie: 0, vent: 0 }), { occasion: 'quotidien' })
  const limites = limitesValise(5)
  assert.equal(tenues.length, 5)
  assert.equal(parCat(pieces, 'haut'), 5)
  for (const cat of ['chaussures', 'veste', 'maille', 'bas']) assert.ok(parCat(pieces, cat) <= limites[cat], cat)
})

test('s’il doit pleuvoir, la seule veste emportée protège', () => {
  const lot = jours(3, { min: 6, max: 10, pluie: 0, vent: 0 }).map((j, i) => (i === 2 ? { ...j, meteo: { ...j.meteo, pluie: 90 } } : j))
  assert.ok(!preparerValise(DRESSING, lot, { occasion: 'quotidien' }).pieces.includes('laine'))
})

test('un long voyage remet des hauts plutôt que de laisser des jours vides', () => {
  assert.equal(preparerValise(DRESSING, jours(9, null), { occasion: 'quotidien' }).tenues.length, 9)
})

test('trop loin pour une prévision : la météo de l’an dernier, rendue aux bonnes dates', async t => {
  const appels = []
  t.mock.method(globalThis, 'fetch', async url => {
    appels.push(String(url))
    return Response.json(appels.length === 1 ? { results: [{ name: 'Lisbonne', country: 'Portugal', latitude: 1, longitude: 2 }] }
      : { daily: { time: ['2026-03-01', '2026-03-02'], temperature_2m_min: [8, 9], temperature_2m_max: [15, 16], wind_speed_10m_max: [5, 5], weather_code: [0, 61], precipitation_sum: [0, 4] } })
  })
  const { estimee, jours: lus } = await chercherMeteos('Lisbonne', ['2027-03-01', '2027-03-02'], '2026-12-30')
  assert.ok(estimee && appels[1].includes('archive') && appels[1].includes('start_date=2026-03-01'))
  assert.deepEqual(lus.map(j => [j.date, j.meteo.pluie]), [['2027-03-01', 0], ['2027-03-02', 70]])
})

test('départ, ordre inverse et phrases qui ne sont pas des voyages', () => {
  const v = t => { const r = comprendreVoyage(t, 3); return r && [r.destination, r.duree, r.dans] }
  assert.deepEqual(v('je pars dans 2 jours à Paris'), null)
  assert.deepEqual(v('je pars dans 2 jours pour 3 jours à Paris'), ['Paris', 3, 2])
  assert.deepEqual(v('je pars à Rome pour 3 jours'), ['Rome', 3, 1])
  assert.deepEqual(v('je pars à Lisbonne 4 jours'), ['Lisbonne', 4, 1])
  assert.deepEqual(v('douze jours à Tokyo'), ['Tokyo', 12, 1])
  assert.deepEqual(v('3 jours à lyon après-demain'), ['Lyon', 3, 2])
  assert.deepEqual(v('il y a une fête, 2 jours à Nantes'), ['Nantes', 2, 1])
  assert.deepEqual(v('3 jours à alger'), ['Alger', 3, 1])
  for (const t of ['2 jours à dormir', 'il me reste 2 jours à travailler', '3 jours à rien faire', 'une semaine à courir', 'il y a 2 jours à Paris il pleuvait', '2 jours à Noël', '0 jours à Paris', 'mariage à Nantes ce week-end', 'dîner à Lyon week-end']) assert.equal(v(t), null, t)
})
