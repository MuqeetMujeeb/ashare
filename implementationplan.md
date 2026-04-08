Ashare Production Codebase Scaffold
Overview
Scaffold the complete production monorepo for Ashare — a "GitHub for video creators" collaboration platform. The codebase spans mobile (React Native), desktop (Electron), backend (Node.js/Express), admin (Next.js), shared packages, and infrastructure (Terraform/K8s/Docker/CI).

Proposed Changes
Given the enormous scope (~150+ files), I'll execute in phases:

Phase 1: Monorepo Root & Shared Packages
package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, .eslintrc.base.js, .prettierrc, .gitignore, README.md
packages/types/ — All shared TypeScript interfaces and enums
packages/constants/ — Chunk size, plan limits, API routes, permission levels
packages/utils/ — sha256, formatBytes, sanitize, retry logic
packages/api-client/ — Axios SDK + WebSocket client
Phase 2: Backend Core
Express app setup, middleware (auth, rate limit, validation, audit, plan limits, admin auth)
Drizzle ORM schema for all 11 tables
Database migrations and seed
All API routes (auth, upload, projects, collab, billing, admin)
Phase 3: Backend Services & Workers
Auth service (JWT + refresh token rotation)
Upload service (chunked upload + assembly)
Project/Session/Clip services
Collaboration services (versions, comments, invites)
Billing service (Stripe checkout, portal, webhooks, metered usage cron)
Media workers (assemble, proxy transcode, thumbnail)
Notify service (WebSocket gateway, Kafka consumer, email)
Phase 4: Mobile App
React Native screens (7 screens)
Components (5 components)
Zustand stores (4 stores)
Custom hooks (3 hooks)
Native iOS Swift modules (5 files — AVFoundation camera, fMP4 chunking, background upload)
Native Android Kotlin modules (5 files — Camera2, chunked recording, WorkManager upload)
Phase 5: Desktop App
Electron main process (main, tray, IPC, auto-updater)
Sync engine (manifest diff, file downloader, delta queue)
Renderer pages (6 pages)
Renderer components (5 components)
Phase 6: Admin Dashboard
Next.js 14 App Router pages (7 pages)
Shared components (5 components)
Phase 7: Infrastructure
Terraform modules (networking, database, storage, CDN, compute, IAM)
Kubernetes Helm charts (8 service charts)
Docker multi-stage Dockerfiles (4 files)
docker-compose.yml (root, for local dev)
GitHub Actions CI/CD workflows (3 workflows)
Environment variable examples (3 .env.example files)
User Review Required
IMPORTANT

This is a massive scaffold (~150+ production files, ~15,000+ lines of code). Generating all files will take significant time. I'll produce complete, compilable code with no placeholders.

WARNING

Some considerations:

Express 5: Express 5 is still in alpha/beta. I'll use express@5.0.1 but note some middleware APIs differ from Express 4.
React Native 0.74: Will use the New Architecture patterns where applicable.
Electron 30: Will use context isolation and preload scripts for security.
Drizzle ORM: Will generate both the schema and SQL migration files.
Open Questions
Should I generate all ~150 files in this session? This will be extremely lengthy. I can alternatively generate the most critical subset (monorepo config, backend, shared packages) first and do the rest iteratively.
Stripe test mode: The .env.example will use sk_test_ prefixed placeholder keys. Is that acceptable?
Native modules: The Swift/Kotlin native camera code is production-grade but will need Xcode/Android Studio project integration. Should I include the bridging headers and Gradle config modifications?
Verification Plan
Automated Tests
TypeScript compilation check: turbo run build across all packages
Lint check: turbo run lint
Docker build verification for backend services
Manual Verification
Review generated Drizzle schema against spec
Review Stripe webhook handler for signature verification
Review native module bridging code