# Ashare — GitHub for Video Creators

A mobile-first, cloud-native collaboration platform for YouTube/short-form video creators and their editors.

## Architecture

```
Ashare/
├── apps/
│   ├── mobile/      # React Native 0.74 — Creator's camera + upload app
│   ├── desktop/     # Electron 30 — Editor's sync + review desktop app
│   ├── backend/     # Node.js 20 + Express 5 — API services
│   └── admin/       # Next.js 14 — Internal admin dashboard
├── packages/
│   ├── types/       # Shared TypeScript interfaces and enums
│   ├── api-client/  # SDK for REST + WebSocket
│   ├── utils/       # Hashing, retry, formatting utilities
│   └── constants/   # Chunk size, plan limits, API routes
├── infra/
│   ├── terraform/   # AWS infrastructure as code
│   ├── kubernetes/  # Helm charts for each service
│   └── docker/      # Multi-stage Dockerfiles
└── .github/
    └── workflows/   # CI/CD pipelines
```

## Quick Start

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

### Local Development

```bash
# Install dependencies
pnpm install

# Start infrastructure (Postgres, Redis, Kafka, MinIO, MailHog)
docker-compose up -d

# Run database migrations
pnpm db:migrate

# Seed development data
pnpm db:seed

# Start all services in development mode
pnpm dev
```

### Environment Setup

```bash
# Copy environment templates
cp apps/backend/.env.example apps/backend/.env.local
cp apps/admin/.env.example apps/admin/.env.local
cp apps/desktop/.env.example apps/desktop/.env.local
```

## Core Concepts

### User Roles

| Role | Platform | Capabilities |
|------|----------|-------------|
| **Creator** | Mobile | Records video, starts projects, invites editors, reviews cuts |
| **Editor** | Desktop | Syncs footage locally, uploads versioned edits |
| **Reviewer** | Mobile/Desktop | View-only, comments, approvals |

### Recording & Upload

The mobile app uses a custom in-app camera (AVFoundation/Camera2) that records in fragmented MP4 format. Every 5 seconds, a new chunk is written and immediately queued for upload. Chunks upload concurrently — by the time recording stops, 90-95% of footage is already in the cloud.

### Real-Time Sync

When clips finish assembly in the cloud, a Kafka event triggers WebSocket notifications to all connected desktop clients. The desktop sync engine diffs its local manifest against the server and downloads only missing files.

## Plans

| Feature | Free | Creator | Pro | Team |
|---------|------|---------|-----|------|
| Storage | 50 GB | 500 GB | 2 TB | 10 TB |
| Projects | 1 | 5 | Unlimited | Unlimited |
| Editor Seats | 1 | 2 | 5 | 20 |
| Max Resolution | 1080p | 4K 60fps | 4K ProRes | 4K ProRes |
| Version History | 7 days | 30 days | 90 days | Unlimited |

## Tech Stack

- **Mobile**: React Native 0.74 + TypeScript + Zustand + React Navigation v6
- **Desktop**: Electron 30 + React 18 + TypeScript
- **Backend**: Node.js 20 + Express 5 + Drizzle ORM + BullMQ + Kafka
- **Admin**: Next.js 14 App Router + Chart.js
- **Database**: PostgreSQL 16 + Redis 7
- **Cloud**: AWS (S3, CloudFront, EKS, RDS, ElastiCache)
- **Payments**: Stripe (subscriptions, metered billing, customer portal)

## License

Proprietary — All rights reserved.
