# AGRIDirect

Marché agricole direct - Plateforme de vente entre producteurs et consommateurs.

## Stack technique

- **API**: Fastify + Prisma + SQLite
- **Web**: Next.js 14 (App Router) + TypeScript
- **Mobile**: Expo + React Native (dans `mobile-standalone/`)
- **Infra**: Docker + Docker Compose

## Structure du projet

```
agridirect/
├── api/                    # Backend Fastify
│   ├── src/server.ts       # Routes API
│   ├── prisma/schema.prisma
│   └── prisma/dev.db       # Base SQLite
├── web/                    # Frontend Next.js
├── mobile-standalone/      # App Expo séparée
├── docker-compose.yml
└── package.json            # Monorepo root
```

## Fonctionnalités

- Authentification (inscription/connexion)
- Catalogue produits par catégorie
- Recherche de produits
- Panier et commandes
- Rôles acheteur/vendeur

## Installation

```bash
npm install
npm run db:push --workspace=api
```

## Démarrage

**Terminal 1 - API:**
```bash
npm run dev:api
```

**Terminal 2 - Web:**
```bash
npm run dev:web
```

## URLs

- Web: http://localhost:3000
- API: http://localhost:3001
- API Health: http://localhost:3001/health

## Routes API

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| POST | /api/auth/register | Inscription |
| POST | /api/auth/login | Connexion |
| GET | /api/categories | Liste catégories |
| GET | /api/products | Liste produits |
| GET | /api/products/:id | Détail produit |
| POST | /api/cart | Ajouter au panier |
| POST | /api/orders | Créer commande |
| GET | /api/orders | Mes commandes |
