import test from 'node:test'
import assert from 'node:assert/strict'
import { comprendre } from '../public/js/demande.js'
import { lirePrevision } from '../public/js/meteo.js'

const cas = [
  ['Demain il fait 12 degrés, je veux être beau, c’est pour le travail', { occasion: 'travail', decalage: 1, soin: true, temperature: { min: 12, max: 12 }, pluie: null }],
  ['entre 5 et 11°, il pleut', { soin: false, temperature: { min: 5, max: 11 }, pluie: 80 }],
  ['Ce soir dîner au resto, il va faire -2', { occasion: 'soiree', decalage: 0, soin: false, temperature: { min: -2, max: -2 }, pluie: null }],
  ['il fait moins 3 et pas de pluie', { soin: false, temperature: { min: -3, max: -3 }, pluie: 0 }],
  ['il va faire froid demain, réunion à 14 h', { occasion: 'travail', decalage: 1, soin: false, temperature: { min: 8, max: 8 }, pluie: null }],
  ['il fait 10-12 degrés', { soin: false, temperature: { min: 10, max: 12 }, pluie: null }],
  ['je veux un pull chaud', { soin: false, temperature: null, pluie: null }],
  ['il fait froid', { soin: false, temperature: { min: 8, max: 8 }, pluie: null }],
  ['quelque chose de simple', { soin: false, temperature: null, pluie: null }],
]
for (const [texte, attendu] of cas) test(`comprend « ${texte} »`, () => assert.deepEqual(comprendre(texte), attendu))

test('lit la prévision du bon jour, et rien si elle manque', () => {
  const daily = { time: ['2026-12-31', '2027-01-01'], temperature_2m_min: [1, 3.4], temperature_2m_max: [6, 8.6], precipitation_probability_max: [10, 70], wind_speed_10m_max: [12, 20], weather_code: [0, 61] }
  assert.deepEqual(lirePrevision({ daily }, '2027-01-01'), { min: 3, max: 9, pluie: 70, vent: 20, resume: 'pluie' })
  assert.equal(lirePrevision({ daily }, '2027-01-05'), null)
})

test('le jour dit est le bon, et une négation n’est pas une occasion', () => {
  const mercredi = 3
  assert.equal(comprendre('après-demain il fait 20 degrés', mercredi).decalage, 2)
  assert.equal(comprendre('samedi soirée', mercredi).decalage, 3)
  assert.equal(comprendre('lundi au bureau', mercredi).decalage, 5)
  assert.equal(comprendre('je ne travaille pas demain', mercredi).occasion, undefined)
  assert.equal(comprendre('je travaille demain', mercredi).occasion, 'travail')
})

test('négations, fourchettes et décimales de la météo', () => {
  for (const [t, min, max, pluie] of [
    ['il fait 12 à 15 degrés', 12, 15, null], ['-3 à 2 degrés', -3, 2, null], ['de 5 à 11 degrés', 5, 11, null], ['il fait 12,5 degrés', 13, 13, null],
    ['il fait pas froid', 18, 18, null], ['il fait pas très chaud', 12, 12, null], ['demain il ne va pas pleuvoir, 10 degrés', 10, 10, 0], ['aucune pluie, 10 degrés', 10, 10, 0],
    ['nettoyage à sec, 10 degrés', 10, 10, null], ['temps sec, 10 degrés', 10, 10, 0],
  ]) { const r = comprendre(t); assert.deepEqual([r.temperature, r.pluie], [{ min, max }, pluie], t) }
})
