# Folio — Lecteur EPUB

Lecteur EPUB mobile-first en JavaScript natif. La lecture, l'import du fichier EPUB et les annotations fonctionnent localement dans le navigateur via IndexedDB.

## Développement

```bash
npm install
npm run dev
```

## Cloudflare

Le projet utilise Cloudflare Workers pour servir les fichiers statiques et expose un point de santé (`/api/health`). D1 est déclaré comme liaison `DB`, avec un schéma versionné dans `migrations/`.

1. Créer une base D1 nommée `folio-epub-reader`.
2. Remplacer `REPLACE_WITH_D1_DATABASE_ID` dans `wrangler.toml` par l'identifiant réel retourné par Wrangler.
3. Créer le dossier `public/` et y placer `index.html`, `styles.css` et `app.js` (étape de packaging/deploy).
4. Exécuter `npm run db:migrate:remote` puis `npm run deploy`.

Ne jamais committer de jeton Cloudflare ni de secret. Authentification et synchronisation D1 ne sont pas encore activées : le Worker répond explicitement `501` aux routes `/api/*` non implémentées et la lecture locale continue de fonctionner indépendamment de D1.

## État

Fondation initiale importée. Prochaine étape : fiabiliser le packaging statique et les migrations, puis concevoir l'authentification et la synchronisation avec conflit/versionnage avant de persister des données personnelles côté serveur.
