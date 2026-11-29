# SOLAR TOGETHER — MASTERPLAN

Nền tảng mua chung và so sánh báo giá điện mặt trời mái nhà theo cộng đồng.

Status: MVP implemented. This document is the plan of record; deviations are listed in §14.

---

## 1. Repository audit

`C:\Opencode` is a workspace of ~30 independent projects. There is no root build, no
shared test suite, and no existing Solar Together code. `masterplan/` is empty.

Consequences:

- The project is created as a self-contained folder `solar-together/` at the workspace root.
- No existing architecture is overwritten or migrated.
- Verification runs inside `solar-together/` only (its own backend venv + its own
  frontend build), per `AGENTS.md`.

Toolchain present on the machine: Python 3.12, Node 24, Docker 29, `uv`, `pnpm`.
No local `psql`, so PostgreSQL runs in Docker and the backend is also containerised.

## 2. Product requirements

A Vietnamese web platform where households, shops, small businesses and SMEs:

1. Register a solar installation requirement (Solar Check).
2. Join or create a local purchasing group (Solar Group).
3. Have a standardised RFQ sent to EPC providers.
4. Receive and compare quotations side by side (Solar Compare).
5. Independently choose a provider and sign their own contract.

The platform is software only. It does not install, manufacture, sell equipment,
pool money, guarantee discounts, or guarantee technical/financial outcomes.

## 3. MVP scope and non-goals

In scope:

- Public landing page, Solar Check calculator with transparent assumptions, group
  listing/creation/join/leave, group detail with enforced status transitions,
  RFQ creation, EPC quotation submission and editing, side-by-side comparison with
  missing-field detection, EPC dashboard, admin dashboard (users, EPC verification,
  groups, RFQs, quotes, complaints, audit log), privacy/terms pages, account page
  with data-deletion request.
- JWT auth (httpOnly cookie) with three roles and backend-enforced authorisation.
- Seeded demo data, clearly labelled as illustrative.
- Alembic migration, pytest suite, ESLint + TypeScript build.

Non-goals (deliberately excluded):

- Payments, escrow, pooled investment, carbon credits, AI matching, real-time bidding,
  chat, notifications, e-signature, document upload storage, i18n beyond Vietnamese,
  dark mode, provider ratings/reviews, ROI "savings" marketing.

## 4. System architecture

```
Browser
  ├── Next.js 15 App Router (TypeScript, Tailwind v4)   :3000
  │     public pages = server components (static content)
  │     authenticated app = client components calling the API with cookies
  └── FastAPI + SQLAlchemy 2 + Alembic                  :8000
        └── PostgreSQL 16                               :5432
```

- One backend owns every rule: calculations, permissions, status transitions,
  privacy filtering. The frontend never computes money or eligibility.
- Auth is a JWT in an httpOnly, SameSite=Lax cookie. Both apps are on `localhost`,
  so the cookie is sent cross-port; CORS allows exactly the configured origin with
  credentials.
- No BFF layer, no state library, no ORM on the frontend. Server data is fetched by
  a single typed `api()` helper; local UI state is React state.
- Docker Compose runs db + backend + frontend. Local (non-Docker) run is documented
  too, with Postgres in Docker and the two apps on the host.

## 5. Database schema

All tables use integer PKs, `created_at` defaults, FK constraints and CHECK
constraints on enum-like string columns (portable between PostgreSQL and SQLite,
which the test suite uses).

| Table | Key columns | Constraints |
|---|---|---|
| `users` | full_name, email, password_hash, role, status, phone | unique email; role ∈ customer/epc/admin; status ∈ active/suspended/pending_deletion |
| `customer_profiles` | user_id, customer_type, province, district, contact_preference, consent_share_contact, consent_privacy_at | unique user_id |
| `epc_profiles` | user_id, company_name, tax_code, description, services, operating_provinces, verification_status, verification_documents, verification_note, submitted_at, reviewed_at, reviewed_by | unique user_id; status ∈ unverified/pending/verified/rejected |
| `solar_assessments` | customer_id, customer_type, province, district, monthly_bill, monthly_consumption_kwh, daytime_ratio, roof_area_m2, roof_authorization, timeframe, input_assumptions, calculated_results, estimate_status | FK user; estimate_status ∈ ok/insufficient_data |
| `groups` | name, province, district, customer_segment, description, target_members, status, deadline, created_by | status ∈ gathering/normalizing/receiving_quotes/comparing/closed/cancelled |
| `group_members` | group_id, customer_id, participation_status, assessment_id, share_contact_with_epc | unique (group_id, customer_id) |
| `rfqs` | group_id, requirements, required_documents, submission_deadline, status, created_by | unique group_id; status ∈ open/closed |
| `quotes` | rfq_id, epc_id, total_price, system_capacity_kwp, panel_*, inverter_*, equipment_specs, installation_scope, *_warranty_months, maintenance_terms, estimated_schedule_days, exclusions, validity_date, supporting_documents, status | unique (rfq_id, epc_id); status ∈ submitted/withdrawn |
| `complaints` | user_id, subject, body, related_group_id, status, admin_note | status ∈ open/resolved |
| `audit_logs` | actor_id, action, entity_type, entity_id, detail, created_at | append-only by convention |

Indexes: `groups(status)`, `groups(province)`, `group_members(customer_id)`,
`quotes(rfq_id)`, `quotes(epc_id)`, `audit_logs(created_at)`.

Privacy review of the schema:

- No national ID, no address line, no bank data, no electricity account number.
- Phone is optional and stored once on `users`; it is never returned by public or
  group endpoints.
- EPC verification evidence is a JSON list of reference labels (not files), returned
  only to admins and the owning EPC.
- Consent is explicit: `group_members.share_contact_with_epc` defaults to `false`.

## 6. API design

Base `/api`. All errors are `{"detail": "..."}` with correct status codes.
Full list with request/response shapes: `README.md` §API.

```
POST   /auth/register            POST /auth/login      POST /auth/logout   GET /auth/me
POST   /assessments/estimate     (public, no persistence)
GET    /assessments              POST /assessments     GET/DELETE /assessments/{id}
GET    /groups                   POST /groups          GET /groups/{id}
POST   /groups/{id}/join         DELETE /groups/{id}/join
PATCH  /groups/{id}/status       POST /groups/{id}/rfq   GET /groups/{id}/rfq
GET    /groups/{id}/quotes
POST   /rfqs/{rfq_id}/quotes     PATCH /quotes/{id}
GET/PATCH /epc/me                POST /epc/me/verification
GET    /epc/rfqs                 GET /epc/quotes
GET    /admin/overview           GET /admin/users     PATCH /admin/users/{id}/status
GET    /admin/epcs               POST /admin/epcs/{user_id}/review
GET    /admin/groups             GET /admin/quotes    GET /admin/audit-log
POST   /complaints               GET /admin/complaints   PATCH /admin/complaints/{id}
POST   /account/deletion-request
```

Authorisation matrix (enforced in FastAPI dependencies, not in the UI):

| Action | customer | epc | admin |
|---|---|---|---|
| read group list/detail | ✓ | ✓ | ✓ |
| create group | ✓ | ✗ | ✗ |
| join/leave group | ✓ own | ✗ | ✗ |
| change group status / create RFQ | creator only | ✗ | ✓ |
| submit/edit quote | ✗ | ✓ own, before deadline | ✗ |
| see quotes for a group | member/creator | own quote only | ✓ |
| EPC verification decision | ✗ | ✗ | ✓ |
| user status change, complaints | ✗ | ✗ | ✓ |

## 7. Frontend page structure

```
/                        landing: hero, 5-step process, 3 features, campaign, trust, footer
/solar-check             calculator form → result panel (inputs, assumptions, formula, limits)
/groups                  filter + paginated grid + create-group form (auth)
/groups/[id]             overview, members count, status timeline, join/leave, RFQ panel, next action
/groups/[id]/compare     side-by-side quote table, sorting, detail expansion, missing-field flags
/epc                     profile, verification status, available RFQs, quote form, my quotes
/admin                   overview, EPC review, users, groups, quotes, complaints, audit log
/login, /register        auth forms with inline validation
/account                 my assessments, my memberships, consent, data-deletion request
/privacy, /terms         legal placeholders with explicit "not legal advice" note
```

Shared components: `Button`, `Input`, `Select`, `Textarea`, `Field`, `Card`,
`Badge`/`StatusBadge`, `Alert`, `Modal`, `EmptyState`, `Spinner`, `Pagination`,
`AppHeader`, `Footer`, `AuthProvider`.

## 8. Authentication and authorisation

- bcrypt password hashing (`bcrypt` package, cost 12).
- JWT HS256, 8-hour expiry, claims `sub` (user id), `role`, `exp`, `iat`.
- Cookie `st_token`: httpOnly, SameSite=Lax, `secure` configurable for deployment.
- `get_current_user` also accepts `Authorization: Bearer` for API testing.
- Suspended / pending-deletion accounts are rejected at authentication time.
- Role dependencies (`require_customer`, `require_epc`, `require_admin`) guard every
  privileged route; ownership checks are done inside the handlers.
- Login and register are rate limited in-process (5 attempts / 60 s / key).
- Demo accounts are seeded with documented passwords and labelled in the UI.

## 9. User workflows

1. Customer registers → creates an assessment → creates or joins a group.
2. Creator (or admin) moves the group `gathering → normalizing`, then creates the
   RFQ, which moves it to `receiving_quotes`.
3. EPC sees open RFQs with aggregate requirements, submits a quote (required fields
   validated), may edit it until the RFQ deadline.
4. Creator moves the group to `comparing`; members open `/groups/[id]/compare`.
5. Each customer decides independently. The platform never selects a provider,
   never ranks by price, never shows a "best" badge.
6. Admin reviews EPC verification evidence and records the decision in the audit log.

## 10. Security and privacy

- Every privileged action re-checks role + ownership server-side.
- Public group payloads contain counts only: no member names, emails, phones, bills.
- Member contact details reach an EPC only for members who explicitly opted in,
  only on the RFQ that belongs to their group, and only while the RFQ is open.
- Quote documents are reference labels; no file upload means no arbitrary file risk.
- Input validation via Pydantic (lengths, ranges, enums, positive numbers, dates).
- `SECRET_KEY` comes from env; `.env.example` has a placeholder, never a real value.
- Audit log records: EPC verification decision, user status change, group status
  change, RFQ creation, complaint resolution, account deletion request.
- Remaining legal review (documented in README): Law on Protection of Personal Data
  91/2025/QH15 obligations, consent record format, retention periods, cross-border
  processing, e-commerce/consumer law wording for the marketplace role, and whether
  group-buying coordination needs any additional registration.

## 11. Testing strategy

Backend (pytest, SQLite in-memory, isolated app + rate-limiter reset per test):

- auth: register customer, duplicate email, login ok/bad password, role gate on
  admin endpoint, suspended account rejection.
- assessments: estimate ok, insufficient data, invalid numbers rejected, ownership
  on read/delete, persisted assessment linked to a membership.
- groups: create, join, duplicate join blocked, leave, creator-only status change,
  invalid transition rejected, public payload contains no PII.
- quotes: EPC submits, missing-field detection, another EPC cannot edit, customer
  cannot submit, deadline blocks editing, non-member cannot read quotes.
- admin: verify EPC, reject unauthorised, resolve complaint, audit entry written.

Frontend: `tsc --noEmit`, `next build`, ESLint. Responsive review at 375/768/1280.

## 12. Implementation milestones

M1 schema + config + auth + tests · M2 assessments + calculation layer ·
M3 groups + memberships + status machine · M4 RFQ + quotes + comparison data ·
M5 EPC + admin surfaces · M6 frontend shell + public pages · M7 authenticated pages ·
M8 seed data · M9 tests, lint, build, Docker, docs, audit.

## 13. Acceptance criteria

The 13 criteria in the brief map to: register/login (M1), assessment (M2),
group create/join (M3), EPC sees RFQ and submits quote (M4), comparison (M4/M7),
admin verification (M5), backend role checks (M1–M5, tested), persistence
(PostgreSQL + Alembic), responsive UI (M6–M7), documented local launch (M9),
passing tests (M9).

## 14. Deviations from this plan

| # | Planned | Actual | Reason | Impact |
|---|---|---|---|---|
| D1 | Tailwind with a config file | Tailwind v4 CSS-first theme tokens in `globals.css` | v4 is the current default for Next 15; no config file needed | Theme lives in one CSS block; no behaviour change |
| D2 | Document upload for EPC evidence | Verification evidence stored as reference labels entered by the EPC | Avoids unauthenticated file storage in an MVP | Real KYC needs object storage + scanning before pilot |
| D3 | `--density`/palette from design-system search | Brand palette fixed to deep green + solar yellow from the brief | The generated palette contradicted the mandatory brand direction | Visual identity follows the brief |
| D4 | Server-side rendering of authenticated pages | Authenticated pages are client components | Avoids duplicating cookie forwarding for every SSR fetch in an MVP | Slightly slower first paint on app pages; SEO is unaffected (public pages are static) |
| D5 | Group membership editable only at join time | Added `PATCH /api/groups/{id}/membership` (assessment + contact consent) | The group creator joins with no assessment and must be able to attach one later | One extra endpoint, covered by the same ownership checks as join |
| D6 | `tailwindcss@4.0.0` as planned | Upgraded to `tailwindcss@4.1.x` + `@tailwindcss/postcss@4.1.x` | 4.0.0 fails Next 15.1 build with `Missing field 'negated' on ScannerOptions.sources` | None; CSS-first tokens unchanged |
| D7 | `GET /api/groups` list only | Added `mine=true` filter | The account page needs "my groups" without a second endpoint | None |

## 15. Technical risks and mitigations

| Risk | Mitigation |
|---|---|
| Calculator numbers read as advice | Assumptions layer + explicit "Dữ liệu minh họa" label + limitations block + no ROI headline |
| Lowest price read as "best" | No ranking, no score, no "recommended" badge; missing fields flagged instead |
| PII leakage to EPCs | Aggregate RFQ payload + opt-in contact list, covered by a test |
| Demo data mistaken for real | `Dữ liệu minh họa` badge on every seeded record and every seeded quote price |
| Group status drift | Explicit transition map in one function, enforced server-side, audited |
| SQLite vs PostgreSQL drift | Portable column types only; Alembic migration is the PostgreSQL source of truth |
