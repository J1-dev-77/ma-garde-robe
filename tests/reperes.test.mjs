import assert from 'node:assert/strict'
import test from 'node:test'
import { rayonVisible } from '../public/js/reperes.js'
import { vueArmoire } from '../public/js/vues/armoire.js'

const hauts = [{ cat: 'veste', haut: -900 }, { cat: 'haut', haut: 40 }, { cat: 'bas', haut: 700 }]
test('la catégorie allumée est celle qui passe sous la barre', () => {
  assert.equal(rayonVisible(hauts, 80, false), 'haut')
  assert.equal(rayonVisible(hauts.map(h => ({ ...h, haut: h.haut + 2000 })), 80, false), 'veste')
  assert.equal(rayonVisible(hauts, 80, true), 'bas')
  assert.equal(rayonVisible([], 80, false), '')
})
test('chaque catégorie du sommaire mène à une section de la page', () => {
  const piece = (id, cat) => ({ id, cat, nom: id, couleurs: [], notes: '', tags: [], chaleur: 2, formalite: 2 })
  const html = vueArmoire({ vetements: [piece('a', 'veste'), piece('b', 'chaussures')], enPreparation: [], looks: [], tenues: [], etiquettes: [], filtre: '', recherche: '', onglet: 'pieces', profil: {} })
  const cles = [...html.matchAll(/data-act="rayon" data-cle="(\w+)"/g)].map(m => m[1])
  assert.deepEqual(cles, ['veste', 'chaussures'])
  for (const c of cles) assert.ok(html.includes(`id="rayon-${c}"`))
})
