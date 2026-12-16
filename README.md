# Riftly

Riftly is a modern platform for following competitive League of Legends.
Explore upcoming and live matches, discover teams and players, and make
better-informed predictions through clear, data-driven insights.

The project is designed for an international audience, with a focus on a
fast, accessible and engaging experience for esports fans.

## Highlights

- Browse upcoming, live and completed matches
- Discover teams, rosters and players
- Compare recent form and match history
- Get statistical match predictions with transparent reasoning
- Create an account and save favorite teams
- Share your own match predictions
- Follow live match updates in real time
- Switch between light and dark themes

## Technology

- **Frontend:** Nuxt 4, Vue, TypeScript and Pinia
- **Backend:** Node.js, Express, TypeScript and Prisma
- **Database:** PostgreSQL
- **Real-time updates:** WebSockets
- **Local development:** Docker Compose

## Project Layout

```text
Riftly/
├── backend/       # API, authentication, data access and real-time events
├── frontend/      # Nuxt application and user interface
├── docker-compose.yml
└── .env.example
```

## Getting Started

### Requirements

- Node.js 20 or later
- npm
- A PostgreSQL database configured for the project

### Run locally

1. Create a local environment file from `.env.example` and fill in the
  required values.

  ```bash
  cp .env.example .env
  ```

2. Install and start the backend:

  ```bash
  cd backend
  npm install
  npm run prisma:generate
  npm run prisma:migrate:deploy
  npm run dev
  ```

3. In a second terminal, install and start the frontend:

  ```bash
  cd frontend
  npm install
  npm run dev
  ```

The frontend runs on `http://localhost:3000` and the API runs on
`http://localhost:4000` by default.

### Security migration deployment

Before applying the session migration in production, create a PostgreSQL backup:

```bash
pg_dump -Fc -d "$DATABASE_URL" -f riftdata-before-sessions.dump
```

Then deploy the additive migration and restart the application through the
normal release process (these commands are not run automatically):

```bash
cd backend
npm run prisma:migrate:deploy
npm run prisma:generate
```

All existing users and data are preserved. Existing JWTs without a `sid` are
rejected after deployment and users must sign in again. To roll back the
application, redeploy the previous application version; keep the new
`web_sessions` table in place unless a database rollback has been reviewed.

### Run with Docker

```bash
docker compose up --build
```

The Docker setup exposes the frontend on `http://localhost:5173` and the API
on `http://localhost:4000`.

## Development Commands

From `backend/`:

```bash
npm run dev       # Start the development server
npm run build     # Build the API
npm start         # Run the production build
```

From `frontend/`:

```bash
npm run dev       # Start the Nuxt development server
npm run build     # Build the production application
npm run preview   # Preview the production build
```

## Administration RiftData

Déployez la migration et l’application via le workflow habituel. Pour un
démarrage manuel, exécutez `npm run prisma:migrate:deploy`,
`npm run prisma:generate` et `npm run build` depuis `backend/`.

Créez un compte via l’inscription, puis activez le premier administrateur avec
la connexion PostgreSQL de l’instance concernée. Exécutez la commande sur le
serveur depuis `backend/` et remplacez l’adresse par celle du compte existant.

```bash
npm run admin:bootstrap -- votre-adresse@exemple.fr
```

Reconnectez-vous et choisissez **Administration** dans le menu du compte.
Le tableau de bord `/admin` affiche les comptes, les sessions valides, les
pronostics web et les favoris. Le graphique agrège les inscriptions, les pronostics et
les favoris actuellement enregistrés par jour UTC sur 7, 30 ou 90 jours.
Les sessions valides ne correspondent pas à une mesure de présence en direct.

La commande d’activation sert au premier administrateur. Les suivants sont
nommés dans l’onglet **Comptes**. La migration ajoute les tables des rôles et du
journal. Le rôle PostgreSQL de déploiement doit disposer des droits `CREATE`
sur le schéma et `REFERENCES` sur `web_users.id`. Chaque changement de rôle et chaque révocation
de sessions demandent le mot de passe de l’administrateur qui effectue l’action.
Un changement de rôle ferme les sessions du compte concerné. Le journal d’audit
enregistre l’auteur, le compte concerné, l’heure et le résultat. Les nouvelles
inscriptions reçoivent le rôle membre.

## Status

Riftly is actively being developed. The current focus is building a polished
core experience for discovering matches, teams and players, while expanding
prediction features and international coverage.

## RiftData esport

L’accueil, le calendrier, les ligues, les annuaires, les statistiques et les
prédictions sont accessibles depuis la navigation principale. Les filtres du
calendrier, des tableaux et des comparatifs sont partageables dans l’URL.
L’API de lecture esport est montée sous `/api/esports`.

### Données de développement

L’export Liquipedia alimente `matches`, `team` et `players`. Les documents
`match2opponents` contiennent les équipes, les scores de séries et les
compositions disponibles. Les documents `match2games` fournissent les résultats
par partie, les côtés, les patchs, les drafts et la télémétrie disponible. Les
identifiants de pages Liquipedia et les clés de séries servent de références.
Une composition observée porte sa date et les statistiques individuelles
utilisent l’équipe et le rôle de la partie.

| Ligue | Saisons présentes depuis | Séries dans l’édition 2026 | Résultats de série | Parties 2026 avec or et kills d’équipe |
| --- | ---: | ---: | ---: | ---: |
| LEC | 2013 | 197 | 189 | 153 |
| LPL | 2013 | 249 | 249 | 232 |
| LCK | 2012 | 183 | 183 | 167 |
| LCS | 2013 | 98 | 93 | 90 |
| CBLOL | 2013 | 141 | 115 | 101 |
| LCP | 2025 | 101 | 97 | 127 |
| Worlds | 2011 | 2 | 0 | 0 |
| MSI | 2015 | 25 | 25 | 0 |
| First Stand | 2025 | 13 | 13 | 45 |

Ce relevé du 6 décembre 2026 couvre 19 188 séries LoL dans toutes les
compétitions de la base. Le dernier créneau est daté du 16 octobre 2026, heure de Paris. La
couverture des rôles, des patchs et des métriques varie selon les parties.
Les classements officiels, la chronologie or/CS/XP, l’attribution des premiers
objectifs, la vision et les solo kills sont absents de l’échantillon vérifié.
Le classement recalculé présente les bilans
de groupes et de saison régulière. Les valeurs manquantes sont affichées comme
indisponibles.

L’API prépare en une fois le catalogue des séries et les identités associées.
Les listes sont paginées et la télémétrie est chargée par lots dans le périmètre
demandé. Sur la base locale, le chargement à froid du catalogue a pris 4,5 s.
Les lectures suivantes, hors réseau et rendu, ont pris 9 ms pour le calendrier
LEC 2026, 11 ms pour son classement statistique joueur en cache et 80 ms pour
la fiche G2. Une lecture SQL de 20 séries datées a utilisé l’index partiel LoL.

### Tableaux de compétition

L’API de la ligue reconstruit les tableaux lors de la lecture du catalogue. Les
rounds, positions et relations proviennent de `matches.match2bracketdata`, et
les identifiants de série proviennent de `match2id`. Pour les nouvelles
importations, conservez le document JSON complet, notamment `lowerMatchIds`,
`loweredges`, `upperMatchId`, `winnerto`, `loserto`, `thirdplace` et
`bracketreset`. Les éditions déjà importées profitent de cette lecture dès le
redémarrage de l’API. Aucune migration supplémentaire n’est nécessaire.

Pour compléter un tableau historique, commencez par examiner son export
Liquipedia. Si une descente est absente, vérifiez-la dans le tableau publié ou
dans le règlement de l’organisateur. Le fichier
`backend/src/modules/esports/bracket-links.json` accepte les compléments
indexés par `match2bracketid`, avec la page exacte, l’URL de la source et les
identifiants de match dans `losers`. Une destination explicite de l’export
Liquipedia garde la priorité. Les identifiants introuvables restent signalés
dans le tableau et les transferts documentés entre phases sont accessibles
dans « Parcours et qualifications ».

Pour vérifier l’import, ouvrez par exemple
`/api/esports/leagues/lec?season=2026&split=summer&phase=playoffs` et examinez
`data.brackets`. Un export ancien peut aussi contenir un créneau ou un
participant provisoire. Pour actualiser le score, le statut et le champion,
rafraîchissez les séries concernées avec l’export de données habituel.

### Modèle

Le modèle retenu estime la victoire de série à partir de l’Elo des séries et
de la forme récente ajustée au niveau des adversaires. La couverture réduit
l’amplitude du signal quand le volume baisse. Les face-à-face et les
compositions restent consultables comme contexte. Le rejeu utilise l’heure de
fin fournie quand elle est connue, puis un délai conservateur de 36 heures
après le début de la série lorsque cette heure manque.

| Jeu d’évaluation | Séries comparables | Référence Brier / log loss | Elo simple | Elo et forme |
| --- | ---: | --- | --- | --- |
| Validation 2025 | 1 143 / 1 213 | 0,23110 / 0,66685 | 0,20648 / 0,60022 | 0,20304 / 0,59217 |
| Test 2026 | 1 199 / 1 277 | 0,25106 / 0,72120 | 0,21341 / 0,61270 | 0,21258 / 0,61120 |

La référence reprend les pondérations historiques avec un calcul à date fixe.
Le test 2026 utilise les coefficients retenus avec la période de validation
2025. Les prévisions effectivement servies avant le début d’une série sont
enregistrées avec leur date, leur modèle, l’ordre des équipes et leurs
probabilités. L’historique distingue ces observations de l’évaluation
rétrospective.

### Import et déploiement

Après accord pour la production, appliquer la migration additive avec la
connexion PostgreSQL du déploiement, puis suivre le processus habituel de build
et de redémarrage.

```bash
cd backend
npm run prisma:migrate:deploy
npm run prisma:generate
npm run build
npm test
npm run esports:audit
```

Le script suivant reçoit un fichier JSON d’une source autorisée.

```bash
npm run esports:import -- ./donnees-officielles.json
```

Le tableau `schedules` accepte `matchObjectId`, `source`, `externalId`,
`fixtureId` facultatif, `startsAt`, `datePrecision`, `status` facultatif et
`observedAt`. Les instants sont au format ISO 8601 avec fuseau. La précision
vaut `confirmed`, `day` ou `unknown`, cette dernière avec un début nul.
Une référence commune `fixtureId` rapproche des séries déjà importées quand
l’organisateur confirme leur identité. Le tableau `standings` accepte
`league`, `season`, `split` et `phase` facultatifs, `source`, `observedAt`
et `groups`. Chaque groupe contient un `label` et ses `rows` avec
`key`, `name`, `rank`, `wins`, `losses`, `draws`, `gamesWon` et
`gamesLost`. Un import répété conserve la dernière observation et les clés
d’origine des matchs.

Le frontend utilise le WebSocket de l’API pour rafraîchir le calendrier.
`NUXT_PUBLIC_WS_MATCHES_URL` définit son URL si le proxy public le sert sur une
origine différente.

Les logos d’équipe passent par `/api/assets/assets/teams/team_…_logo.png`.
`ASSET_ORIGIN` désigne le service d’images joignable par le backend. Le
développement peut utiliser le proxy public existant
`https://neyznn.fr/api/assets/`. Sur le VPS, cette variable désigne l’adresse
locale du service d’images. Les variantes disponibles proviennent du
catalogue des équipes.

```bash
cd frontend
npm run build
npm exec -- nuxt prepare
npm exec --yes --package=vue-tsc --package=typescript@5.9.3 -- vue-tsc --noEmit -p .nuxt/tsconfig.app.json
```

## Contributing

Contributions, ideas and feedback are welcome. Please keep changes focused,
use clear commit messages and make sure the affected application builds before
opening a pull request.
