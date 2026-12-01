# Carnet Budget

Application mobile multiplateforme (Android et iOS) de gestion des dépenses quotidiennes et des revenus, réalisée dans le cadre du module **Développement Web et Multiplateforme** selon le cahier des charges SmartBudget.

Toutes les données (transactions, catégories, budgets, écritures récurrentes et préférences) sont enregistrées localement dans **Expo SQLite** pour fonctionner hors connexion. La devise affichée par défaut est le dirham marocain (`MAD`).

## Installation et exécution

### Installer l’APK Android

L’APK autonome est généré dans `livrables/Carnet-Budget.apk` (il embarque son bundle JavaScript et fonctionne sans connexion Internet ; pour GitHub, il peut être joint en pièce jointe d’une *Release*).

```sh
adb install -r livrables/Carnet-Budget.apk
```

### Lancer depuis le code source

Prérequis : Node.js 24, JDK et Android Studio (SDK + émulateur). Sur macOS, Xcode permet de compiler la version iOS.

```sh
npm ci
npm run android
```

Pour lancer iOS sur macOS : `npm run ios`. Pour démarrer uniquement Metro : `npm start`.

## Parcours de l’application

| Onglet | Contenu |
|---|---|
| **Synthèse** | Solde disponible, revenus et dépenses du mois, solde du mois, taux d’épargne, graphique comparatif et 5 dernières écritures. Bouton d’accès aux statistiques détaillées (jour, semaine, mois, année) avec diagramme circulaire, histogramme et courbe d’évolution du solde. |
| **Journal** | Ajout, modification et suppression des dépenses et revenus. Recherche par texte, filtres (dates, type, catégorie, mode de paiement) et tri par date ou par montant. |
| **Enveloppes** | Budgets mensuels globaux ou par catégorie, barre de progression, consommé, reste disponible et alertes locales au franchissement des seuils de 80 % et 100 %. |
| **Outils** | Thème clair/sombre, devise d’affichage (`MAD`, `EUR`, `USD`, sans conversion), gestion des catégories (avec réaffectation obligatoire avant suppression), écritures récurrentes, export CSV, rapport financier mensuel PDF en noir et blanc, sauvegarde/restauration JSON et verrouillage local (PIN à 6 chiffres et biométrie). |

## Conception et livrables

- [Rapport technique (7 pages, noir et blanc)](docs/rapport-technique.pdf) et [vidéo de démonstration](livrables/demonstration.mp4).
- Diagrammes UML 2.x en noir et blanc (`docs/uml/`) :
  - [Cas d’utilisation](docs/uml/cas-utilisation.svg)
  - [Diagramme de classes](docs/uml/classes.svg)
  - [Séquence : saisie d’une dépense et alerte budgétaire](docs/uml/saisie.svg)
  - [Séquence : suppression et réaffectation d’une catégorie](docs/uml/reaffectation-categorie.svg)
  - [Séquence : écritures récurrentes](docs/uml/recurrences.svg)
- [Schéma SQLite](docs/schema.sql), synchronisé avec `src/database/schema.ts`.
- Captures d’écran : [Synthèse](docs/captures/synthese.png) et [Journal](docs/captures/journal.png).

## Vérifications

```sh
npm run typecheck
npm test
```

Les 10 tests automatisés (`tests/data.test.mjs` et `tests/exports.test.mjs`) contrôlent la persistance SQLite, les clés étrangères composites, les filtres et tris, les calculs statistiques, les seuils budgétaires 80 % / 100 %, la réaffectation atomique des catégories, l’idempotence des récurrences, la sauvegarde/restauration JSON, l’export CSV et la mise en forme noir et blanc du rapport PDF.

## Organisation du code

```text
SmartBudget-Amie/
├── App.tsx
├── src/
│   ├── models/        # Types TypeScript
│   ├── database/      # Schéma SQLite, initialisation et transactions
│   ├── repositories/  # Requêtes SQL paramétrées par table
│   ├── services/      # Statistiques, sauvegarde JSON, exports CSV/PDF, notifications
│   ├── context/       # CarnetContext et LockContext (PIN + biométrie)
│   ├── hooks/         # Chargement asynchrone et rattrapage des récurrences
│   ├── utils/         # Formatage, dates et périodes calendaires
│   ├── components/    # Composants UI, formulaires et graphiques
│   ├── screens/       # Synthèse, Journal, Enveloppes, Outils
│   └── navigation/    # Navigation par onglets (Bottom Tabs)
├── docs/              # Rapport technique, 5 diagrammes UML, schéma SQL, captures
├── livrables/         # APK installable (local / Release) et vidéo de démonstration
└── tests/             # Tests automatisés SQLite et exports
```
