import test from 'node:test'
import assert from 'node:assert/strict'
import { detourer, detourerBlanc } from '../public/js/detourage.js'

const image = (l, h, couleur) => {
  const d = new Uint8ClampedArray(l * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) d.set([...couleur(x, y), 255], (y * l + x) * 4)
  return d
}
const dans = (x, y) => x >= 30 && x < 70 && y >= 20 && y < 80

test('retire un fond uni et garde le vêtement', () => {
  const r = detourer(image(100, 100, (x, y) => (dans(x, y) ? [30, 50, 90] : [235, 232, 228])), 100, 100)
  assert.ok(r)
  assert.equal(r.pixels[3], 0)
  assert.equal(r.pixels[(50 * 100 + 50) * 4 + 3], 255)
  assert.ok(r.boite.x >= 26 && r.boite.x <= 30 && r.boite.l >= 40 && r.boite.l <= 48, JSON.stringify(r.boite))
})

test('supporte un éclairage progressif', () => {
  assert.ok(detourer(image(100, 100, (x, y) => (dans(x, y) ? [150, 20, 30] : [200 + x / 4, 200 + x / 4, 195 + x / 4])), 100, 100))
})

test('garde une zone claire enfermée dans le vêtement', () => {
  const r = detourer(image(100, 100, (x, y) => (x > 45 && x < 55 && y > 45 && y < 55 ? [235, 232, 228] : dans(x, y) ? [30, 50, 90] : [235, 232, 228])), 100, 100)
  assert.equal(r.pixels[(50 * 100 + 50) * 4 + 3], 255)
})

test('renonce si le fond est chargé ou si tout disparaîtrait', () => {
  const bruit = image(100, 100, (x, y) => [(x * 83 + y * 47) % 256, (x * 31 + y * 97) % 256, (x * 59) % 256])
  assert.equal(detourer(bruit, 100, 100), null)
  assert.equal(detourer(image(100, 100, () => [240, 240, 240]), 100, 100), null)
})

const dessin = (l, h, couleur) => { const p = new Uint8ClampedArray(l * h * 4); for (let i = 0; i < l * h; i++) p.set([...couleur(i % l, Math.floor(i / l)), 255], i * 4); return p }

test('corrige un fond gris clair en blanc, puis le rend transparent', () => {
  const r = detourerBlanc(dessin(40, 40, (x, y) => (x > 9 && x < 30 && y > 9 && y < 30 ? [40, 50, 90] : [236, 232, 234])), 40, 40)
  assert.equal(r.pixels[3], 0)
  assert.equal(r.pixels[(20 * 40 + 20) * 4 + 3], 255)
  assert.deepEqual(r.boite, { x: 8, y: 8, l: 24, h: 24 })
})
test('refuse une image sans fond clair', () => assert.equal(detourerBlanc(dessin(40, 40, () => [90, 90, 90]), 40, 40), null))
