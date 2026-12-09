# Folio — Lecteur EPUB

Lecteur EPUB mobile-first en JavaScript natif. La lecture, l'import du fichier EPUB et les annotations fonctionnent localement dans le navigateur via IndexedDB.

## Développement

```bash
npm install
npm run dev
```

## Cloudflare

Le Worker sert les fichiers statiques de `public/`. La lecture et les données de l’utilisateur restent locales dans IndexedDB; aucun compte ni base distante n’est requis. Les routes API ne sont pas activées.

Avant publication, exécuter `npm install` puis `npm run check`. Le workflow GitHub reconstruit `public/` depuis les fichiers source, vérifie la suite de contrôles, puis déploie sur Cloudflare si les secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` sont configurés. Sans ces secrets, le workflow laisse le déploiement au build Git Cloudflare connecté.

Pour un déploiement manuel, configurer Wrangler avec le compte Cloudflare voulu et lancer `npm run deploy`. Le workflow synchronise notamment `backup-format.js` dans `public/`; ne pas omettre ce script lors d’un packaging manuel.

## Collection locale

Le lecteur conserve le livre actif et archive les ouvrages précédents dans la bibliothèque IndexedDB. La collection regroupe les livres, les passages aimés ou surlignés, les fiches de lecture et un espace « Mon parcours ». Les fiches restent modifiables depuis la collection après remplacement du livre actif. La recherche de passages porte sur leur texte, leur chapitre et leur ouvrage.

Le profil présente les livres terminés et en cours, les passages gardés, les fiches, les auteurs et le temps indicatif mesuré pendant les sessions actives du lecteur. Les accomplissements sont attribués une seule fois et stockés localement. Les sessions sont suspendues lorsque l’application passe en arrière-plan.

Les sauvegardes JSON exportent les livres, passages, fiches, sessions et accomplissements. La restauration vérifie la version et les relations avant de remplacer les données locales. L’activité mensuelle est calculée depuis les sessions et événements enregistrés. La synchronisation serveur et les comptes restent hors périmètre.
