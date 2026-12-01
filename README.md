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

Les routes `/api` renvoient du JSON. Les identifiants sont des entiers strictement positifs.

| Méthode | Route | Corps JSON | Réponse réussie | Refus possibles |
| --- | --- | --- | --- | --- |
| GET | `/` | — | 200, page d'accueil | — |
| GET | `/health` | — | 200, `{"status":"ok"}` | — |
| GET | `/api/users` | — | 200, tableau d'utilisateurs | — |
| GET | `/api/products` | — | 200, tableau de produits avec leur stock | — |
| GET | `/api/orders` | — | 200, tableau de commandes, annulées comprises | — |
| GET | `/api/orders/:id` | — | 200, commande | 400, 404 |
| POST | `/api/orders` | `{"userId":1,"productId":1,"quantity":2}` | 201, commande créée et en-tête `Location` | 400, 404, 409, 415 |
| PATCH | `/api/orders/:id/status` | `{"status":"shipped"}` | 200, commande modifiée | 400, 404, 409, 415 |
| POST | `/api/orders/:id/cancel` | — | 200, commande annulée | 400, 404, 409 |

Création : `userId`, `productId` et `quantity` sont obligatoires, numériques et entiers strictement positifs. Le client et le produit doivent exister et le stock doit être suffisant.
Statuts acceptés : `preparing`, `shipped`, `delivered`, `cancelled`. Seuls `preparing → shipped → delivered` et `preparing → cancelled` sont autorisés. Le statut `cancelled` peut aussi être demandé via PATCH ; la commande n'est jamais supprimée.

Pour POST `/api/orders` et PATCH, utiliser `Content-Type: application/json`. Les corps JSON sont limités à 100 Ko (413 au-delà).
Les erreurs ont le format `{"error":{"code":"INSUFFICIENT_STOCK","message":"Stock insuffisant."}}`.

| Code HTTP | Codes d'erreur |
| --- | --- |
| 400 | `INVALID_INPUT` (champs, identifiant ou statut invalides), `INVALID_JSON` (JSON mal formé) |
| 404 | `USER_NOT_FOUND`, `PRODUCT_NOT_FOUND`, `ORDER_NOT_FOUND`, `ROUTE_NOT_FOUND` |
| 409 | `INSUFFICIENT_STOCK`, `INVALID_TRANSITION` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 415 | `UNSUPPORTED_MEDIA_TYPE` |
| 500 | `INTERNAL_ERROR`, `ORDER_ID_EXHAUSTED` |

Une erreur interne peut survenir sur toute route. Un refus métier ne modifie ni les commandes ni le stock.

Exemple PowerShell :

```powershell
$order = Invoke-RestMethod http://localhost:3000/api/orders -Method Post -ContentType 'application/json' -Body '{"userId":1,"productId":1,"quantity":1}'
Invoke-RestMethod "http://localhost:3000/api/orders/$($order.id)"
Invoke-RestMethod "http://localhost:3000/api/orders/$($order.id)/cancel" -Method Post
```

## État du projet

Serveur, fichiers statiques, Docker et persistance JsonDB disponibles. La création de commandes valide le client, le produit et la quantité, puis déduit le stock et produit des événements internes après enregistrement.
Les commandes suivent les statuts `preparing → shipped → delivered`. L'annulation est possible uniquement en préparation et restitue le stock une seule fois ; la commande est conservée avec le statut `cancelled`.
La livraison est automatique 20 secondes après l'expédition. L'échéance est persistée : au redémarrage, le serveur reprend le délai restant ou livre immédiatement si elle est dépassée. Une ancienne commande expédiée sans échéance reçoit un délai de 20 secondes au démarrage.
L'API REST est disponible. Le SSE, le suivi en direct et les bonus restent à implémenter.
