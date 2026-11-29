# PRE-PILOT PLAN — Solar Together

Stage 2 hardening. No product redesign. Every item below is either a defect in the
existing implementation, a verification gap, or a documented blocker.

Baseline (Stage 1): 49 backend tests pass on SQLite; `tsc --noEmit` clean; `next build`
13 routes; Docker Compose written but never built.

---

## 0. Inspection summary

Files read before planning: `MASTERPLAN.md`, `AUDIT.md`, `README.md`, all backend
modules (`models`, `schemas`, `security`, `deps`, `assumptions`, `serializers`,
`ratelimit`, `audit`, `db`, `config`, `seed`, 7 routers), backend tests, and frontend
`api`, `auth`, `solar-check`, `groups/[id]`, `epc`, `account`, `register`, `admin`.

Environment: Docker 29.7.2 (daemon started for this audit), Node 24, Python 3.12,
Playwright 1.63 available.

## 1. Risk register

| ID | Severity | Risk | Evidence in code |
|---|---|---|---|
| R1 | **High** | EPC contact list returned for closed/expired RFQs, contradicting the documented rule "only while the RFQ is open" | `routers/epc.py::get_rfq` always passes `include_contacts=_consented_contacts(...)` |
| R2 | **High** | Contact-sharing consent has no timestamp, so consent cannot be evidenced or audited | `GroupMember.share_contact_with_epc` is a bare boolean |
| R3 | **High** | EPC verification is not fully auditable: reviewer identity never surfaced, decision note optional, a verified provider can never be revoked | `admin.py::review_epc`, `serializers.epc_profile`, `schemas.VerificationReviewIn` |
| R4 | **High** | Default `SECRET_KEY` is accepted silently; deploying without env makes every session forgeable | `config.py` fallback value, no startup guard |
| R5 | Medium | Admin list `total` equals the number of rows returned (capped at 200), so it under-reports and hides truncation | `admin.py` four list endpoints use `len(rows)` |
| R6 | Medium | Expired RFQs still appear as available to EPCs; `deadline_passed` ignores the deadline | `epc.py::list_rfqs`, `epc.py::get_rfq` |
| R7 | Medium | Calculator produces absurd output for degenerate inputs (near-zero derived consumption → 4-digit-year payback); `roof_area_m2=0` is silently treated as "not provided"; `daytime_ratio=0` yields no warning | `assumptions.py::estimate` |
| R8 | Medium | Admin can silently cancel a data-deletion request by setting the account back to `active` | `admin.py::set_user_status` + `UserStatusIn` |
| R9 | Medium | `NEXT_PUBLIC_API_URL` is a runtime env in Compose but Next bakes it at build time | `docker-compose.yml`, `frontend/Dockerfile` |
| R10 | Medium | No healthchecks on backend/frontend; `depends_on` without conditions | `docker-compose.yml` |
| R11 | Medium | No documented retention policy or deletion-completion path; deletion requests accumulate forever | `account.py`, docs |
| R12 | Low | JWT cannot be revoked before its 8h expiry (logout only clears the cookie) | `security.py`, `auth.py` |
| R13 | Low | Rate limiter keys on `request.client.host`; behind a proxy every client shares one bucket | `ratelimit.py`, `auth.py` |
| R14 | Low | Docker build context includes `node_modules`/`.venv` (no `.dockerignore`) | `frontend/`, `backend/` |

Non-issues confirmed by reading the code (recorded so they are not re-litigated):
SQL injection (all queries are ORM-bound), XSS (no `dangerouslySetInnerHTML`), password
storage (bcrypt cost 12 over a SHA-256 pre-hash), role escalation at registration
(`role` is `Literal["customer","epc"]`), CSRF (SameSite=Lax + JSON-only API), PII in
public group payloads (serializer emits counts only).

## 2. Work items

Each item names the test that proves it. No item is marked done without an actual run.

### W1 — Consent traceability (R2)
- Add `group_members.contact_consent_at` (nullable timestamptz).
- Set on join/update when consent is granted; clear on withdrawal.
- Return it in `membership_public` and in the EPC contact list.
- Record privacy-policy consent for **every** role at registration in `audit_logs`
  with a policy version constant.
- Test: grant → timestamp present; withdraw → null; EPC contact entry carries timestamp.

### W2 — Contact exposure window (R1)
- `GET /epc/rfqs/{id}` returns `contacts` only while the RFQ is open **and** before the
  deadline; otherwise an empty list plus `contacts_withheld_reason`.
- Test: close the RFQ → contacts gone; past deadline → contacts gone.

### W3 — EPC verification auditability (R3)
- `VerificationReviewIn.note` becomes required (min 5 chars).
- Re-review allowed for `verified` profiles (revocation), still recorded.
- Admin payload exposes `reviewed_by` (name/email), `reviewed_at`, evidence labels and
  the decision note.
- Admin UI shows reviewer, date, evidence, reason; review form available for
  `verified` too, labelled "Thu hồi xác minh".
- Test: review without note → 422; approve → verified + reviewer set; re-review to
  rejected → status changes and audit row written.

### W4 — Secret guard (R4)
- Fail fast at startup when `SECRET_KEY` is the shipped placeholder **and**
  `COOKIE_SECURE=true` (i.e. looks like a real deployment). Warn loudly otherwise.
- Test: importing `main` with the guard env set raises.

### W5 — Admin list honesty (R5)
- `total` becomes a real `COUNT(*)`; add `limited: true` when the 200-row cap bites.
- Admin UI prints "Hiển thị N trên TOTAL" when truncated.
- Test: 3 users, `page_size` behaviour → `total` correct.

### W6 — RFQ availability (R6)
- `GET /epc/rfqs` excludes RFQs past their deadline.
- `deadline_passed` = closed **or** past deadline.
- Test: deadline in the past → not listed, detail says passed.

### W7 — Calculation integrity (R7)
- Warn when derived consumption is implausibly small (< 10 kWh/month).
- Warn when simple payback exceeds 25 years (no headline change, just disclosure).
- `roof_area_m2 == 0` → explicit warning, no silent fallback.
- `daytime_ratio == 0` → explicit warning that savings are zero.
- Document rounding (`0.5 kWp` granularity) in `LIMITATIONS`.
- New `tests/test_calculations.py` with fixed, reproducible cases (exact expected
  numbers) plus boundary cases.

### W8 — Deletion request integrity (R8, R11)
- Admin status change refuses to touch `pending_deletion` accounts (409).
- Document retention policy in `README.md` + `AUDIT.md`; privacy page updated to
  Law 91/2025/QH15 + Decree 356/2025/ND-CP.
- Test: admin cannot reactivate a pending-deletion account.

### W9 — Docker correctness (R9, R10, R14)
- `frontend/Dockerfile`: `ARG NEXT_PUBLIC_API_URL` before `npm run build`.
- `.dockerignore` for both images.
- Healthchecks: backend `/api/health` via python, frontend `/` via wget.
- `depends_on: condition: service_healthy` for frontend → backend → db.
- Build and run the whole stack, verify migrations, seed, persistence across restart.

### W10 — Browser journey (Playwright)
- Config + spec in `frontend/e2e/`.
- Journey: register → assessment → group → second account joins → RFQ → EPC quote →
  customer compares → admin reviews verification.
- Screenshots at 1280×800, 768×1024, 390×844 for key pages; error/empty/permission
  states captured.

### W11 — PostgreSQL test run
- `conftest.py` uses `setdefault` so `DATABASE_URL` can point at PostgreSQL.
- Run the full pytest suite against the Compose PostgreSQL, not SQLite.

## 3. Deliberately not doing

- No Redis, no Celery, no S3: no measured requirement in a single-process pilot.
- No document upload: storage + malware scanning is a separate, larger decision; the
  auditable manual-review process (W3) satisfies the requirement without it.
- No admin pagination: not necessary below 200 rows; W5 makes truncation honest.
- No JWT revocation store: needs shared state; documented as a pre-multi-user blocker.
- No i18n, no redesign, no new product surface.

## 4. Implementation status (Stage 2 run, 29/11/2026)

| Item | Status | Evidence |
|---|---|---|
| W1 consent traceability | Already in code; verified | `test_contact_consent_records_and_clears_a_timestamp`, `test_privacy_consent_is_recorded_for_every_role` |
| W2 contact window | Already in code; verified | `test_contacts_are_withheld_after_the_group_leaves_receiving_quotes` |
| W3 EPC auditability | Already in code; verified | `test_review_requires_a_written_reason`, `test_verified_provider_can_be_revoked_and_it_is_audited`, browser test 11 |
| W4 secret guard | Already in code | `config.check_secret_key`, called from `main` |
| W5 admin list honesty | Already in code; EPC list capped for consistency | `test_overview_and_list_totals_report_real_counts` |
| W6 RFQ availability | Already in code | `test_contacts_are_withheld_after_the_deadline` |
| W7 calculation integrity | Extended: roof-too-small warning | `test_roof_smaller_than_minimum_system_is_disclosed` |
| W8 deletion integrity | Already in code; admin label corrected | `test_admin_cannot_reactivate_a_pending_deletion_account`, browser test 10 |
| W9 Docker | Build + run verified end to end | `AUDIT.md` §A |
| W10 browser journey | **Added** | `frontend/e2e/pilot.spec.ts`, 13 tests, 18 screenshots |
| W11 PostgreSQL tests | **Ran**: 71 passed on PG 16.16 | `AUDIT.md` §A.2 |

## 5. Deviation log

| ID | Planned | Actual | Reason |
|---|---|---|---|
| P1 | Add `.dockerignore` | Already present | No change needed |
| P2 | Implement W1–W8 | Already implemented before this run | Re-verified by running the suite and the browser journey; reports were not trusted blindly |
| P3 | W10 Playwright journey | New `playwright.config.ts`, `e2e/pilot.spec.ts`, `test:e2e` script | The journey was the real gap |
| P4 | W7 warnings as listed | Added a warning when the roof allows less than the 0.5 kWp floor | Test audit revealed a silent constraint breach |
| P5 | — | `/admin/epcs` now uses the same 200-row cap and honest `limited` flag | Consistency with other admin lists |
| P6 | — | Admin labels `pending_deletion` as "Chờ xóa dữ liệu" and hides the reactivate action | API already refused it; the UI mislabelled it |
| P7 | Admin pagination if necessary | Not implemented | Fewer than 200 rows in the pilot; `total`/`limited` now truthful |
| P8 | No Redis | Not added | No measured multi-process need |
| P9 | No document upload | Not added | Manual review is auditable without file storage; flagged as a pilot blocker |
| P10 | — | Playwright uses `channel: "chromium"` | The bundled headless shell fails to spawn on this Windows host (`spawn UNKNOWN`) |

## 6. Known outcome

Readiness: **controlled demonstration**. Not yet a controlled pilot with real users —
the blocking items are listed in `AUDIT.md` §G and §H.
