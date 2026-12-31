# Ma garde-robe

Un dressing personnel : on photographie ses vêtements, et le site propose chaque soir une tenue pour le lendemain selon la météo, l'occasion et les goûts.

- **Dressing** : photo prise au téléphone, pièce refaite sur fond blanc par une IA, catégories et étiquettes.
- **Tenue du lendemain** : météo, pièces au lavage, rotation des vestes, demande en une phrase (« dîner demain, sans jean »).
- **Choix du soir** : on garde ou on passe chaque idée en glissant, puis des duels départagent les dernières. Notification à l'heure choisie.
- **Voyage** : valise et tenues jour par jour.

Le dépôt contient seulement le code. Les vêtements, les photos et le mot de passe n'y sont pas.

## Technique

JavaScript sans framework, Cloudflare Workers, D1 (données), KV (photos) et Workers AI. Prévu pour l'offre gratuite.

## Lancer chez soi

Il faut Node.js 22 ou plus récent et un compte Cloudflare gratuit.

1. `npm install`
2. Créer un fichier `.dev.vars` avec une ligne `MOT_DE_PASSE=` suivie du mot de passe de son choix.
3. `npx wrangler d1 migrations apply garde-robe --local`
4. `npm run dev`, puis ouvrir http://localhost:4518

Tests : `npm test`

## Mettre en ligne

Les identifiants D1 et KV de `wrangler.jsonc` sont ceux de l'installation d'origine : il faut les remplacer par les siens.

1. `npx wrangler d1 create garde-robe` et `npx wrangler kv namespace create PHOTOS`, puis copier les deux identifiants dans `wrangler.jsonc`.
2. `npx wrangler d1 migrations apply garde-robe --remote`
3. `npx wrangler secret put MOT_DE_PASSE`
4. `npx wrangler deploy`
