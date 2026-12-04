# API

The current route contract is also available from local FastAPI OpenAPI at `/docs`. All feature routes use the `/api/v1` prefix. Use a bearer access token for private endpoints. Public login uses a rotating refresh cookie in browsers or a dedicated Android refresh header. Status codes distinguish missing records, invalid data, rejected permissions and conflicts.

| Area | Routes |
| --- | --- |
| Sessions | `POST /auth/register`, `/login`, `/refresh`, `/logout`, ``/forgot-password`, `/reset-password` |
| Account | `GET/PATCH/DELETE /users/me`, `GET/PATCH /users/preferences` |
| Citizen reports | `GET/POST /incidents` and `/civic-complaints`; `GET/PATCH /{reference}`; `POST /{reference}/additional-information` and `/{reference}/reopen` under either collection |
| Attachments | `GET/POST /evidence`, `GET/DELETE /evidence/{id}`, `GET /evidence/{id}/download`, `POST /evidence/{id}/associate` |
| Contacts | `GET/POST /contacts`, `PATCH/DELETE /contacts/{id}`, `POST /contacts/{id}/verify` |
| Notifications | `GET /notifications`, `PATCH /notifications/{id}/read`, `POST /notifications/read-all` |
| AI | `POST /voice/transcribe`, `POST /ai/analyze-report`, `GET /ai/jobs/{id}`, `POST /ai/jobs/{id}/cancel` |
| SOS | `POST /sos/activate`, `GET /sos/active`, `GET /sos/{id}`, `POST /sos/{id}/location`, `/end`, and `/acknowledge` |
| Foreground sharing | `GET/POST /location-shares`, `POST /location-shares/{id}/location`, `/{id}/end` and `/public` |
| Reviewer | `GET /admin/reports`, `/reports/{reference}`, `/evidence`, `/reviewers`, `/analytics`, `/departments`, `/audit-logs`, and `/sos`; `POST /admin/reports/{reference}/status`, `/assign`, `/notes`, and `/admin/departments` |

Report submission uses a multipart `report` JSON string with explicit consent plus up to five repeated `files` parts. Evidence upload uses repeated `files` and an optional `reportId` reference. Speech submission uses `audio`, `language` and `consent`. Accepted jobs return an identifier and a state that can be polled. Job output is an editable suggestion and cannot submit a report. For public location retrieval, send the token in the JSON body. The app puts the token in the share URL fragment so the browser does not send it with page navigation.

