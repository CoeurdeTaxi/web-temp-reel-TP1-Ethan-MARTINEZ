# Web Temps Réel — TP 1

Suivi de commandes en temps réel avec Express 5 et TypeScript.

[Dépôt Git](https://github.com/CoeurdeTaxi/web-temp-reel-TP1-Ethan-MARTINEZ)

## Docker

Prérequis : Docker avec Compose. Depuis le dossier du projet :

```sh
docker compose up --build -d
```

Ouvrir http://localhost:3000. Aucun fichier `.env` n'est nécessaire.
Les données JsonDB sont conservées dans le volume `app-data`, dans `/app/data/database.json`.

Pour arrêter : `docker compose down`. Le volume est conservé.

## Lancement local

Prérequis : Node.js 18+ et npm.

```sh
npm ci
npm run build
npm start
```

Ouvrir http://localhost:3000. Pour personnaliser le port, copier `.env.example` en `.env` et modifier `PORT`. Le fichier `.env` est chargé au démarrage et ignoré par Git ; `.env.example` est le modèle à committer.

`npm run dev` compile puis démarre le serveur, sans rechargement automatique.
`npm run typecheck` vérifie le typage.

## Données

Au premier démarrage, la base contient deux utilisateurs, trois produits et aucune commande. Les données existantes sont conservées au redémarrage.
En local, le fichier est `data/database.json` ; son chemin est configurable avec `DB_FILE` dans `.env`.

## Routes

| Méthode | Route | Réponse |
| --- | --- | --- |
| GET | `/` | Page d'accueil (200) |
| GET | `/health` | `{"status":"ok"}` (200) |

## État du projet

Serveur, fichiers statiques, Docker et persistance JsonDB disponibles. La création de commandes valide le client, le produit et la quantité, puis déduit le stock et produit des événements internes après enregistrement.
Les commandes suivent les statuts `preparing → shipped → delivered`. L'annulation est possible uniquement en préparation et restitue le stock une seule fois ; la commande est conservée avec le statut `cancelled`.
L'API de commandes, la livraison automatique, le SSE, le suivi en direct et les bonus restent à implémenter.
