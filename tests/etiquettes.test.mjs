import test from 'node:test'
import assert from 'node:assert/strict'
import { etiquettesDe, nommerTenue, normaliserTags, normaliserVetement } from '../public/js/moteur.js'
import { MAX_PAR_JOUR, aHabiller } from '../public/js/mannequin.js'

const pull = { ...normaliserVetement({ nom: 'Pull écru', cat: 'maille', couleurs: ['blanc'], chaleur: 4, formalite: 2, tags: 'coton, Coton , ample' }), id: 'a' }
const chino = { ...normaliserVetement({ nom: 'Chino beige', cat: 'bas', couleurs: ['beige'] }), id: 'b' }

test('les étiquettes sont nettoyées, sans doublon', () => {
  assert.deepEqual(normaliserTags('coton, Coton , ample,,'), ['Coton', 'Ample'])
  assert.deepEqual(normaliserTags(undefined), [])
  assert.equal(normaliserTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length, 8)
})
test('une pièce montre ses étiquettes, sa saison et son style', () => {
  assert.deepEqual(etiquettesDe(pull), ['Coton', 'Ample', 'Hiver', 'Décontracté'])
})
test('une tenue faite par les règles porte un nom parlant', () => {
  assert.equal(nommerTenue(['a', 'b'], [pull, chino]), 'Pull blanc et chino beige')
  assert.equal(nommerTenue(['a', 'b'], [{ ...pull, nom: 'Chemise Oxford' }, chino]), 'Chemise blanche et chino beige')
})

const base = { ia: true, profil: { mannequin: true }, enPreparation: [], occupe: '', date: 'j', essais: [], tenues: [{ id: 'j', items: ['a', 'b'], choisieLe: 1 }], mannequin: { cours: '', echecs: {} } }
test('le mannequin du jour se crée une seule fois par tenue', () => {
  assert.deepEqual(aHabiller(base), ['a', 'b'])
  assert.equal(aHabiller({ ...base, essais: [{ items: ['b', 'a'] }] }), null)
})
test('pas de mannequin sans clé, pendant une création, ni après un échec', () => {
  assert.equal(aHabiller({ ...base, ia: false }), null)
  assert.equal(aHabiller({ ...base, mannequin: { cours: 'x', echecs: {} } }), null)
  const echecs = new Proxy({}, { get: () => 'raté' })
  assert.equal(aHabiller({ ...base, mannequin: { cours: '', echecs } }), null)
})
test('les images automatiques sont plafonnées pour une même journée', () => {
  const essais = Array.from({ length: MAX_PAR_JOUR }, (_, i) => ({ items: [`z${i}`], jour: 'j' }))
  assert.equal(aHabiller({ ...base, essais }), null)
})
test('le mannequin reste en veille tant qu’il n’est pas activé, ou que des pièces attendent', () => {
  assert.equal(aHabiller({ ...base, profil: { mannequin: false } }), null)
  assert.equal(aHabiller({ ...base, enPreparation: [{ rendu: 'attente' }] }), null)
})
test('seules les pièces refaites proprement sont montrées', async () => {
  const { trier } = await import('../public/js/etat.js')
  const r = trier([{ id: 1, propre: 'x' }, { id: 2, propre: '' }], true)
  assert.deepEqual([r.vetements.map(v => v.id), r.enPreparation.map(v => v.id)], [[1], [2]])
})
