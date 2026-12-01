# Web Temps Réel — TP 1

Suivi de commandes en temps réel avec Express 5 et TypeScript.

[Dépôt Git](https://github.com/CoeurdeTaxi/web-temp-reel-TP1-Ethan-MARTINEZ)

## Docker

Prérequis : Docker avec Compose. Depuis le dossier du projet :

```sh
docker compose up --build -d
```

Ouvrir http://localhost:3000. Aucun fichier `.env` n'est nécessaire.
Le volume `app-data` est prévu pour les données JsonDB dans `/app/data`.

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

## Routes

| Méthode | Route | Réponse |
| --- | --- | --- |
| GET | `/` | Page d'accueil (200) |
| GET | `/health` | `{"status":"ok"}` (200) |

## État du projet

Serveur, fichiers statiques et configuration Docker disponibles. Persistance JsonDB, API de commandes, SSE, suivi en direct et bonus à implémenter.
