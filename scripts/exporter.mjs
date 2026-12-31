// Copie le dressing local dans donnees/export/ : documents.sql (D1) et photos-N.json (KV), prêts pour la mise en ligne.
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { getPlatformProxy } from 'wrangler'

const SORTIE = new URL('../donnees/export/', import.meta.url)
const PAR_LOT = 20 // un envoi KV groupé est limité à 100 Mo
const sql = t => `'${t.replaceAll("'", "''")}'`

const { env, dispose } = await getPlatformProxy({ remoteBindings: false })
try {
  await rm(SORTIE, { recursive: true, force: true })
  await mkdir(SORTIE, { recursive: true })
  const { results: documents } = await env.BASE.prepare('SELECT collection, id, donnees FROM documents').all()
  await writeFile(new URL('documents.sql', SORTIE), documents.map(d =>
    `INSERT OR REPLACE INTO documents (collection, id, donnees) VALUES (${sql(d.collection)}, ${sql(d.id)}, ${sql(d.donnees)});`).join('\n') + '\n')

  const textes = documents.map(d => d.donnees).join('\n')
  let cles = []
  let curseur
  do {
    const page = await env.PHOTOS.list({ cursor: curseur })
    cles = [...cles, ...page.keys]
    curseur = page.list_complete ? undefined : page.cursor
  } while (curseur)
  const utiles = cles.filter(c => textes.includes(c.name)) // les photos orphelines ne partent pas en ligne
  let octets = 0
  for (let i = 0; i < utiles.length; i += PAR_LOT) {
    const lot = await Promise.all(utiles.slice(i, i + PAR_LOT).map(async ({ name, metadata }) => {
      const contenu = Buffer.from(await env.PHOTOS.get(name, 'arrayBuffer'))
      octets += contenu.length
      return { key: name, value: contenu.toString('base64'), base64: true, metadata }
    }))
    await writeFile(new URL(`photos-${i / PAR_LOT}.json`, SORTIE), JSON.stringify(lot))
  }
  console.info(`${documents.length} documents, ${utiles.length} photos (${(octets / 1e6).toFixed(1)} Mo), ${cles.length - utiles.length} orphelines ignorées`)
} finally { await dispose() }
