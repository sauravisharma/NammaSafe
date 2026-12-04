# Security and privacy

Use synthetic data in this application. The backend intentionally supports local demonstration and test environments. Delivery and contact verification are simulated. NammaSafe has no dispatch integration.

- Argon2id hashes passwords. Short-lived JWTs are coupled to revocable refresh sessions. Refresh tokens are high-entropy and stored by digest on the server. Login and verification have process-local throttling.
- Browser refresh cookies use HttpOnly and SameSite Strict. Credentialed CORS accepts explicit origins. The Android refresh token is encrypted with the Android Keystore. Debug builds may allow an explicitly configured local HTTP endpoint.
- The API checks object ownership and reviewer scope. Confidential reports are accessible by the owner, administrators and their assigned reviewer. Department officers only review non-confidential civic complaints in their department. Reviewer notes remain separate from citizen timelines.
- Uploads are validated by size and file signature, encrypted under random file IDs, and served through authorized downloads with integrity checks and audit events. The service worker avoids API and private response caching. File signatures do not detect all malformed or malicious content.
- Account deletion requires password and explicit confirmation. Account data is removed through database cascades and encrypted blob removal is queued. Routine cleanup in this demo deletes evidence after 90 days and AI jobs and stored coordinates after one day. Reports and audit entries require a production retention policy.
- Location links are optional, expire, and can be revoked. Anyone holding an unexpired link can retrieve a recent position. Foreground tracking stops when its controls are left or permission is withdrawn. The public map contains only demonstration resource data.
- AI is optional, consent-gated and local. Treat suggestions as untrusted estimates and review them before submission. Use synthetic transcripts during evaluations.

Before any real-world use, the project needs independently reviewed access controls and privacy practices, a funded and staffed response model, verified notification providers and recipient consent, secure deployment with TLS and managed secrets, device security testing, monitored abuse limits, and backup and retention procedures. There is no production recovery or emergency service-level guarantee.

