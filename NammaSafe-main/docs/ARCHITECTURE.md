# Architecture

The repository contains one shared TanStack route tree. TanStack Start renders the web document. Vite builds a client entry point for Capacitor. Citizen and reviewer demonstrations use the same application context. In API mode, TanStack Query owns server records and invalidates affected views after a successful write. Polling refreshes report timelines and reviewer queues.

| Layer | Responsibility |
| --- | --- |
| Citizen screen modules | Onboarding, account, report forms, recording, evidence, trusted contacts, help and emergency controls |
| Reviewer portal | Scoped queues, reassignment, citizen-visible status notes, internal notes, analytics and SOS monitoring |
| Request boundary | JSON and multipart requests, per-request authorization, token refresh, cancellation for reads |
| FastAPI | Validation, authorization, workflow transactions, API health, local AI jobs |
| Database | Account and contact verification, sessions, reports, timelines, assignments, notes, evidence metadata, audit, SOS and sharing |
| Encrypted files | Attachment ciphertext and temporary AI audio, addressed by random IDs and accessed through the API |

A shared reports table stores incidents and civic complaints with distinct categories, routes and privileges. User-facing references are independent of the internal UUIDs. Report review changes create a timeline entry and notification in the same database transaction. Evidence uses a storage-provider interface, and deletion records are drained from a database-backed queue. Encrypted evidence and the database must be backed up together with controlled key access.

The browser uses an in-memory access token and an HTTP-only refresh cookie. The Android bridge uses the native keystore for refresh storage. The PWA service worker caches only approved static resources and serves a generic offline screen when navigation fails. Mock mode is isolated and uses synthetic state that resets on reload.

