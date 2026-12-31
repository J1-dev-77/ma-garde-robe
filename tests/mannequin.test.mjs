import test from 'node:test'
import assert from 'node:assert/strict'
import { aHabiller } from '../public/js/mannequin.js'
import { consigne, descriptionApres } from '../public/js/planche.js'
import { vueTenue } from '../public/js/vues/tenue.js'

const DATE = '2027-01-01'
const piece = (id, cat, plus = {}) => ({ id, nom: id, cat, couleurs: ['noir'], chaleur: 2, formalite: 2, tags: [], propre: 'x', ...plus })
const VETEMENTS = [piece('h', 'haut'), piece('b', 'bas'), piece('c', 'chaussures')]
const items = ['h', 'b', 'c']
const tenue = (plus = {}) => ({ id: DATE, date: DATE, items, choix: 0, propositions: [{ items, titre: 'Idée', pourquoi: '', source: 'ia' }], ...plus })
const etat = (plus = {}) => ({
  ia: true, vetements: VETEMENTS, enPreparation: [], tenues: [tenue()], looks: [], essais: [], date: DATE, decalage: 1, semaine: false, occupe: '',
  plan: { occasion: 'quotidien', note: '', autour: '' }, profil: { mannequin: false }, ville: '', meteoJour: null, historique: [], mannequin: { cours: '', echecs: {} }, ...plus,
})
const choisie = (plus = {}) => etat({ tenues: [tenue({ choisieLe: 1 })], ...plus })
const VOIR = /Voir sur le mannequin/

test('avant ton choix : on valide, on ne génère pas', () => {
  const html = vueTenue(etat())
  assert.match(html, /Je choisis celle-ci/)
  assert.doesNotMatch(html, VOIR)
})

test('après ton choix : le bouton du mannequin apparaît, même si le mode automatique est en veille', () => {
  const html = vueTenue(choisie())
  assert.match(html, VOIR)
  assert.doesNotMatch(html, /Je choisis celle-ci/)
  assert.match(vueTenue(etat({ tenues: [tenue({ porteeLe: 1 })] })), VOIR)
})

test('pas de bouton sans IA, ni pendant la création ; bloqué si un autre mannequin est en cours', () => {
  assert.doesNotMatch(vueTenue(choisie({ ia: false })), VOIR)
  const pendant = vueTenue(choisie({ mannequin: { cours: 'b+c+h', echecs: {} } }))
  assert.match(pendant, /s’habille/)
  assert.doesNotMatch(pendant, /class="voir"/)
  assert.doesNotMatch(pendant, /data-act="habiller">/)
  assert.match(vueTenue(choisie({ mannequin: { cours: 'autre', echecs: {} } })), /data-act="habiller" disabled/)
})

test('image prête : on la montre et on peut la refaire ; un échec propose de réessayer', () => {
  const html = vueTenue(choisie({ essais: [{ id: 'e', items, img: 'photo' }] }))
  assert.match(html, /Mannequin portant/)
  assert.match(html, /Refaire l’image/)
  assert.match(vueTenue(choisie({ mannequin: { cours: '', echecs: { 'b+c+h': 'l’IA est occupée' } } })), /L’IA est occupée.*Réessayer/s)
})

test('le mode automatique attend aussi ton choix', () => {
  const actif = { profil: { mannequin: true } }
  assert.equal(aHabiller(etat(actif)), null)
  assert.deepEqual(aHabiller(choisie(actif)), items)
})

test('la consigne décrit la pièce, sans les remarques sur la photo ni la marque du nom', () => {
  const texte = consigne([piece('h', 'haut', { nom: 'Polo Marquetest', description: 'short-sleeved polo with white stripes. In image 0 it is folded; show it unfolded.' }), VETEMENTS[1]])
  assert.match(texte, /short-sleeved polo with white stripes/)
  assert.doesNotMatch(texte, /folded|Marquetest/)
  assert.match(texte, /"b"/)
})

test('une pièce voisine sur la photo n’entre pas dans la consigne', () => {
  const texte = consigne([piece('b', 'bas', { description: 'charcoal wide-leg trousers, 1.5 cm belt loops. The black trousers underneath are not part of it.' })])
  assert.match(texte, /1\.5 cm belt loops/)
  assert.doesNotMatch(texte, /underneath/)
})

test('changer les couleurs d’une pièce efface sa description, le reste la garde', () => {
  const v = { couleurs: ['gris', 'noir'], description: 'charcoal trousers' }
  assert.equal(descriptionApres(v, ['noir']), '')
  assert.equal(descriptionApres(v, ['noir', 'gris']), 'charcoal trousers')
})
