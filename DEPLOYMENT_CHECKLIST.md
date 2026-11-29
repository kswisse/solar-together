# Deployment checklist — public competition demo

Work top to bottom. Nothing here is optional for a demo an external judge will open.
"Verified" means the step was actually executed and its output observed, not assumed.

Legend: `[ ]` not done · `[x]` done and verified · `[!]` done by the user in a dashboard

---

## A. Repository

- [x] Working tree contains no `.env`, `*.db`, `node_modules/`, `.next/`, `.venv/` or build output
- [x] `.gitignore` covers secrets, local databases, test artifacts and Freebuff state
- [x] `.env.example` contains placeholders only
- [x] Secret scan over the source tree returns nothing (no provider keys, private keys, tokens)
- [x] Local database files are untracked
- [x] Screenshots contain only synthetic data
- [ ] Commit created and pushed to a **private** GitHub repository
- [ ] Default branch is `main`

## B. Demo safety mode

- [x] `DEMO_MODE=true` is server-enforced, not only a UI flag
- [x] `POST /api/auth/register` returns 403 in demo mode and writes no user (tested)
- [x] `GET /api/meta` reports `demo_mode`, `registration_enabled`, the banner text (tested)
- [x] Seed gives the admin a random password in demo mode and never prints it
- [x] Phone numbers returned to EPC accounts are masked in demo mode (tested)
- [x] Site-wide banner renders from `NEXT_PUBLIC_DEMO_MODE=true`
- [x] Solar Check and the group-creation form show the synthetic-data disclaimer
- [x] Login page hides the admin account in demo mode
- [x] Backend refuses to start in demo mode with the placeholder `SECRET_KEY` (tested)

## C. Database (Neon)

- [ ] [!] Neon project created in **Singapore (`aws-ap-southeast-1`)**
- [ ] [!] Pooled connection string copied, kept out of Git, chat and screenshots
- [ ] `DATABASE_SSLMODE=require` set on the backend service
- [ ] `alembic upgrade head` ran successfully against Neon (visible in the deploy log)
- [ ] `python -m app.seed` run **exactly once**
- [ ] Re-running the seed prints "Demo data already present" (no duplicates)
- [ ] No local demo database was migrated, reset or deleted

## D. Render

- [ ] [!] Blueprint `render.yaml` applied (two services, free plan, Singapore)
- [ ] Backend health check `/api/health` green
- [ ] Frontend health check `/` green
- [ ] `SECRET_KEY` is Render-generated, not the development placeholder
- [ ] `FRONTEND_ORIGIN` matches the deployed frontend origin exactly (no wildcard, no trailing slash)
- [ ] `NEXT_PUBLIC_API_URL` is the deployed backend origin (not `localhost`)
- [ ] No Render Postgres database exists
- [ ] No paid plan, add-on or billing upgrade was selected

## E. Live verification (against the public URLs)

- [ ] Homepage loads over HTTPS with a valid certificate
- [ ] No `localhost` request in the browser network log
- [ ] No uncaught console error, no 5xx response
- [ ] Demo banner visible on the homepage
- [ ] `customer1@demo.solartogether.vn` can log in
- [ ] `epc1@demo.solartogether.vn` can log in
- [ ] Customer can create a group
- [ ] A second customer can join that group
- [ ] EPC can submit a quotation on the resulting RFQ
- [ ] Customer can open the comparison view
- [ ] `/admin` is not reachable without the admin account
- [ ] No admin credential appears anywhere on the public site
- [ ] Registration is refused from the UI **and** from a direct API call
- [ ] Mobile viewport (390×844) renders without horizontal scroll
- [ ] Deletion of the demo database is not triggered by any test run

## F. Communications

- [ ] Competition submission text links to the demo and calls it a demonstration
- [ ] No claim of real customer savings, verified providers or market demand
- [ ] Judges are told the accounts are shared and the data is synthetic

---

## Rollback

1. Render → service → **Deploys** → previous successful deploy → **Redeploy**.
2. If the schema moved, `alembic downgrade -1` manually, then redeploy the matching code.
3. If the demo must go offline immediately: Render → **Suspend** both services.

## After the demonstration

- Reset the synthetic dataset only if it was polluted by a test run:
  `python -m app.seed --reset` against the **Neon** URL (never the local one).
- Suspend the services so no idle compute is consumed.
