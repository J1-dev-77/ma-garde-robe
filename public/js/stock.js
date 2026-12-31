// Accès aux données : copie en mémoire, enregistrée sur le serveur. Le reste du site ne connaît que ces fonctions.
import { appeler } from './serveur.js'

const TRIS = { tenues: 'date', meteo: 'date', plans: 'date', refus: 'cree', looks: 'cree', essais: 'cree', vetements: '', reglages: '' }

export const urlPhoto = id => (id ? `/_blob/${encodeURIComponent(id)}` : '')

const trier = (liste, cle) => (cle ? [...liste].sort((a, b) => (a[cle] < b[cle] ? 1 : -1)) : liste)

/** Lit toutes les données puis les garde à jour. Lance une erreur `connexion` s'il faut le mot de passe. */
export async function ouvrirStock({ surDonnees }) {
  let copie = {}
  let ecritures = 0 // écritures commencées ou finies : une lecture plus ancienne qu'elles est périmée
  const publier = collection =>
    surDonnees(collection, trier(Object.entries(copie[collection] ?? {}).map(([id, d]) => ({ ...d, id })), TRIS[collection]))
  const noter = (collection, id, donnees) => {
    const { [id]: _, ...reste } = copie[collection] ?? {}
    copie = { ...copie, [collection]: donnees ? { ...reste, [id]: donnees } : reste }
    publier(collection)
  }
  const envoyer = async (collection, id, demande) => {
    ecritures += 1
    try { await appeler(`documents/${collection}/${id}`, demande) } finally { ecritures += 1 }
  }

  async function recharger() {
    const avant = ecritures
    const { documents, ia } = await appeler('donnees')
    if (avant !== ecritures) return recharger()
    copie = Object.fromEntries(Object.keys(TRIS).map(c => [c, {}]))
    for (const { collection, id, donnees } of documents) if (copie[collection]) copie[collection][id] = donnees
    Object.keys(TRIS).forEach(publier)
    return { ia }
  }
  const { ia } = await recharger()

  const enregistrer = async (collection, id, donnees) => {
    await envoyer(collection, id, { methode: 'PUT', json: donnees })
    noter(collection, id, donnees)
  }
  return {
    ia,
    recharger,
    enregistrer,
    modifier: async (collection, id, donnees) => {
      await envoyer(collection, id, { methode: 'PATCH', json: donnees })
      noter(collection, id, { ...copie[collection]?.[id], ...donnees })
    },
    ajouter: async (collection, donnees) => {
      const id = crypto.randomUUID()
      await enregistrer(collection, id, donnees)
      return { id }
    },
    supprimer: async (collection, id) => {
      await envoyer(collection, id, { methode: 'DELETE' })
      noter(collection, id, null)
    },
    deposerPhoto: blob => appeler('photos', { methode: 'POST', blob }),
    supprimerPhoto: id => appeler(`photos/${id}`, { methode: 'DELETE' }),
  }
}
