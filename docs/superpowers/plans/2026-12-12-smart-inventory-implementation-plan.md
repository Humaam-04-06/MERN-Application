# Smart Inventory & Order Management System — Phased Implementation Plan

> **Execution Protocol:** Work is divided into 12 small, sequential phases. Every phase strictly follows:
> 1. **TDD (Red → Green → Refactor):** Write failing **unit + integration tests** FIRST, watch them fail, implement minimal clean code, verify all pass.
> 2. **Phase Verification & Demo Guide:** Report exact files created/changed, tests run, `npm audit` status, and exact commands for you to verify locally.
> 3. **Security Agent Red-Team Audit:** Probe the completed phase against the security checklist and report all bugs, vulnerabilities, and loopholes in bullet points **without fixing them yet** so you can review and decide.
> 4. **User Approval Gate:** Wait for your approval before applying fixes or moving to the next phase.

**Spec:** [`docs/superpowers/specs/2026-12-12-smart-inventory-design.md`](../specs/2026-12-12-smart-inventory-design.md)  
**Skills Applied Automatically Across Every Phase:** `gravitas`, `test-driven-development`, `api-and-interface-design`, `security-and-hardening`, `code-review-and-quality`, `systematic-debugging`, `verification-before-completion`, `frontend-ui-engineering`, `hallmark`, `shadcn-ui`, `accessibility-engineering`, `browser-testing-with-devtools`.

---

## Global Constraints
- Auth tokens MUST live exclusively in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies — never `localStorage` or `sessionStorage`.
- All API boundaries validated via `zod`; consistent `{ error: { code, message, details } }` error contract.
- Every phase must pass **Unit Tests**, **Integration Tests**, and **`npm audit`** before handoff.
- Frontend pages (**16 pages total**) are built **one by one** in Phases 9–11, using your prompt/assets direction per page.

---

## Approved Libraries, Packages & Pre-Built Repos

### Backend (`server/`)
- **Core MERN:** `express`, `mongoose` (`sanitizeFilter: true`), `dotenv`, `jsonwebtoken`, `bcryptjs`, `nodemailer`, `multer`, `cloudinary`
- **Security & Validation:** `zod`, `helmet`, `cors`, `hpp`, `cookie-parser`, `express-rate-limit`, `file-type` (magic-byte file verification)
- **MFA & Observability:** `otplib`, `qrcode` (TOTP authenticator + QR setup alongside 6-digit email OTP), `pino`, `pino-http` (sensitive-field redaction)
- **Testing:** `vitest`, `supertest`, `mongodb-memory-server`

### Frontend (`client/`)
- **Core:** `react`, `react-dom`, `react-router-dom`, `axios` (`withCredentials: true` + CSRF header interceptor)
- **UI & Design System:** `tailwindcss`, `@tailwindcss/vite`, **shadcn/ui** (`github.com/shadcn-ui/ui` pattern with `@radix-ui/react-*` accessible primitives, `class-variance-authority`, `clsx`, `tailwind-merge`), `lucide-react` (vector icons)
- **UX, Forms, Server State & Charts:** `sonner` (`github.com/emilkowalski/sonner` toasts), `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `recharts` (Admin sales/order analytics charts)
- **Testing:** `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `msw`

### Local Dev Infrastructure (`docker-compose.yml`, optional)
- `mongo:7` (local MongoDB container if not using Atlas)
- **Mailpit** (`github.com/axllent/mailpit`) — local SMTP sink + web inbox (`localhost:8025`) to inspect all 6 Nodemailer emails live

---

## Target Repository Layout
```text
d:\MERN_Application_TASK\
├── docker-compose.yml              # Optional local MongoDB + Mailpit SMTP catcher
├── .gitignore
├── docs/superpowers/
│   ├── specs/2026-12-12-smart-inventory-design.md
│   └── plans/2026-12-12-smart-inventory-implementation-plan.md
├── server/
│   ├── package.json
│   ├── .env.example
│   ├── src/
│   │   ├── config/                 # env.js (Zod), db.js, cloudinary.js, logger.js (Pino)
│   │   ├── middleware/             # security.js, csrf.js, rateLimiter.js, auth.js, validate.js, upload.js, errorHandler.js
│   │   ├── models/                 # User.js, Category.js, Product.js, Order.js
│   │   ├── utils/                  # crypto.js (JWT/OTP/HMAC/token hash), emailTemplates.js, mailer.js, rls.js
│   │   ├── modules/                # auth/, categories/, products/, orders/, users/, admin/ (routes, controller, service, schema)
│   │   ├── app.js                  # Express app factory (exported for Supertest)
│   │   └── server.js               # Entry point + graceful shutdown
│   └── tests/
│       ├── unit/
│       └── integration/
└── client/
    ├── package.json
    ├── vite.config.js              # build.sourcemap: false
    ├── src/
    │   ├── styles/                 # tokens.css, base.css
    │   ├── lib/                    # api.js (Axios + CSRF), queryClient.js, cn.js
    │   ├── context/                # AuthContext.jsx, CartContext.jsx
    │   ├── components/             # ui/ (shadcn/Radix primitives), layout/, shared/
    │   ├── pages/                  # public/, auth/, user/, admin/ (16 pages total)
    │   └── App.jsx
    └── tests/
        ├── unit/
        └── integration/
```

---

## Phase Breakdown (12 Phases)

### Phase 1: Project Foundation, Env Validation, Security Middleware & Health API
- **Deliverables:** Root `.gitignore`, `docker-compose.yml` (`mongo:7` + `axllent/mailpit`), `server/package.json`, `server/.env.example`, `server/src/config/env.js` (Zod fail-fast validation enforcing strong `JWT_SECRET >= 32` chars), `server/src/config/logger.js` (Pino with redaction of passwords/tokens/cookies/OTP), `server/src/middleware/security.js` (`helmet` CSP, strict `cors` allowlist, `hpp`, body size caps, NoSQL key sanitizer), `server/src/middleware/csrf.js` (double-submit CSRF token), `server/src/middleware/rateLimiter.js`, `server/src/middleware/errorHandler.js`, `server/src/app.js` + `GET /api/health` + `GET /api/csrf-token`.
- **TDD Tests:**
  - *Unit:* `env.test.js` (rejects weak/missing `JWT_SECRET`), `logger.test.js` (redacts secrets/tokens/cookies), `csrf.test.js` (blocks mutating request without matching CSRF header/cookie).
  - *Integration:* `health.test.js` (verifies `200 OK`, Helmet headers, CORS blocks untrusted origin, rate-limit headers present, malformed JSON returns standard `400` JSON without stack trace).
- **Security Agent Red-Team Focus:** Header leakage, CORS misconfiguration, NoSQL operator injection in query/body, CSRF bypass attempts, stack trace / secret exposure.

### Phase 2: Database Models & Core Security Helpers
- **Deliverables:** Mongoose schemas in `server/src/models/` (`User.js`, `Category.js`, `Product.js`, `Order.js`) with `sanitizeFilter: true`, strict field selection (`passwordHash` `select: false`), `bcryptjs` (12 rounds) helpers, SHA-256 token hashing + HMAC-SHA256 webhook/signature verification utility (`server/src/utils/crypto.js`), and RLS-style ownership scoping helper (`server/src/utils/rls.js`).
- **TDD Tests:**
  - *Unit:* `crypto.test.js` (bcrypt hash/verify, SHA-256 token hash, timing-safe HMAC signature verify), `models.validation.test.js` (rejects negative price/stock, invalid order status enum, missing required fields).
  - *Integration:* `models.db.test.js` using `mongodb-memory-server` (unique email/category slug index enforcement, `passwordHash` omitted by default `find`, RLS helper prevents cross-user query match).
- **Security Agent Red-Team Focus:** Mass assignment vulnerabilities, leaked password/token hashes in JSON serialization, weak hashing rounds, timing attacks on signature/token comparison.

### Phase 3: SMTP Email Service (Nodemailer — All 6 Transactional Emails)
- **Deliverables:** `server/src/utils/emailTemplates.js` (XSS-escaped HTML + plain-text builders for all 6 events: Signup Verification, Verification Confirmed, Forgot Password, Password Reset Confirmation, Order Placement Confirmation, Order Status Update) and `server/src/utils/mailer.js` (Nodemailer transporter supporting SMTP config + test transport sink).
- **TDD Tests:**
  - *Unit:* `emailTemplates.test.js` (all 6 templates render required links/order numbers/status and escape `<script>` payloads in user names/product titles).
  - *Integration:* `mailer.test.js` (verifies Nodemailer sends expected payloads for all 6 events without logging `SMTP_PASS` or user tokens).
- **Security Agent Red-Team Focus:** HTML/template injection (XSS inside emails), header/CRLF injection in email subjects/addresses, SMTP credential exposure in logs/errors.

### Phase 4: Authentication, Email Verification, Password Recovery & MFA
- **Deliverables:** `server/src/modules/auth/` (`register`, `verify-email`, `resend-verification`, `login`, `mfa/verify`, `mfa/setup-totp`, `logout`, `me`, `forgot-password`, `reset-password`), `server/src/middleware/auth.js` (`requireAuth`, `requireActiveUser`, `requireRole`), `httpOnly` + `SameSite=Lax` cookie management, strict auth/OTP rate limiters.
- **TDD Tests:**
  - *Unit:* JWT token signing/verification edge cases, OTP generation/expiry/max-attempt lockout.
  - *Integration:* Full auth lifecycle against `mongodb-memory-server` + mocked mailer: register → verify email → login → MFA OTP/TOTP verify → `/me` → logout → forgot/reset password; negative cases: unverified/deactivated account blocked, expired/reused reset token rejected, invalid CSRF rejected, brute-force rate limit triggered.
- **Security Agent Red-Team Focus:** Token fixation, OTP brute-force, account enumeration on login/forgot-password, privilege escalation via `role` in register body, deactivated user session reuse, cookie flags.

### Phase 5: Category & Product/Inventory CRUD + Secure Image Upload
- **Deliverables:** `server/src/modules/categories/` (`GET/POST/PATCH/DELETE /api/categories`), `server/src/modules/products/` (`GET /api/products` with search/category/price filters & pagination, `GET /api/products/:id`, `POST/PATCH/DELETE /api/products`), `server/src/middleware/upload.js` (Multer memory storage + `file-type` magic-byte JPEG/PNG/WebP check + 2 MB limit) + Cloudinary/safe storage service.
- **TDD Tests:**
  - *Unit:* `upload.test.js` (rejects disguised `.exe`/`.svg`/oversized buffers, accepts real PNG/JPEG magic bytes), `productQuery.test.js` (regex-escaped safe search filter).
  - *Integration:* Category CRUD + delete blocked when products exist; Product CRUD + pagination + search/filter; RBAC (customer blocked `403` on Admin mutations); multipart upload rejection for invalid magic bytes.
- **Security Agent Red-Team Focus:** ReDoS in search regex, SVG/HTML upload XSS, path traversal/filename injection, SSRF if image URLs are handled, unauthenticated/non-admin product mutation.

### Phase 6: Order Placement (Atomic Stock Control), History & Admin Lifecycle
- **Deliverables:** `server/src/modules/orders/` — Customer (`POST /api/orders`, `GET /api/orders/my`, `GET /api/orders/:id`), Admin (`GET /api/orders`, `PATCH /api/orders/:id/status`); atomic conditional stock deduction (`findOneAndUpdate` with `stock: { $gte: qty }`), automatic rollback if multi-item order fails mid-way, stock restoration when cancelled, transactional emails on placement & status updates (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`).
- **TDD Tests:**
  - *Unit:* Order pricing calculation (server-derived from DB prices, ignoring client-sent prices!), valid order status transition map.
  - *Integration:* Concurrent order placement race test (prevents negative stock), BOLA/IDOR test (User A gets `403`/`404` on User B's order), admin status transition + stock restore on cancel + confirmation/status email verification.
- **Security Agent Red-Team Focus:** Price/quantity tampering (`price: 0` or `quantity: -5` from client), BOLA/IDOR on `/api/orders/:id`, race condition overselling, invalid status transition bypass (e.g. `Cancelled` → `Delivered`).

### Phase 7: User Profile Management, Admin User Management & Dashboard Stats
- **Deliverables:** `server/src/modules/users/` (`GET/PATCH /api/users/profile`, `PATCH /api/users/password`, `PATCH /api/users/mfa`), `server/src/modules/admin/` (`GET /api/admin/users`, `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id/status`, `DELETE /api/admin/users/:id`, `GET /api/admin/dashboard`), plus CLI seed script `server/src/scripts/seedAdmin.js` (env-driven, no hardcoded weak credentials).
- **TDD Tests:**
  - *Unit:* Dashboard aggregation formatter & profile field allowlist tests.
  - *Integration:* Profile update & password change (verifies old password), MFA toggle, Admin user list/detail/activate/deactivate/delete, guard preventing admin from deleting/deactivating own account, dashboard KPI accuracy.
- **Security Agent Red-Team Focus:** Mass assignment (`role: 'admin'` or `isVerified: true` in profile PATCH), password change without current password check, self-lockout, PII leakage in user list responses.

### Phase 8: Frontend Foundation, Axios + CSRF Client, Auth/Cart State & Layout Shell
- **Deliverables:** `client/` scaffold (React + Vite + Tailwind CSS v4, `build.sourcemap: false`), `tokens.css` & `base.css`, shadcn/ui-style accessible primitives (`Button`, `Input`, `Card`, `Badge`, `Dialog`, `Select`, `Table`, `Skeleton` via Radix UI + `cva`), `Sonner` `<Toaster />`, `TanStack Query` client, `src/lib/api.js` (Axios with `withCredentials: true` + automatic `X-CSRF-Token` fetch/attach), `AuthContext` (hydrates via `/api/auth/me`, zero `localStorage` tokens), `CartContext`, `ProtectedRoute` & `AdminRoute`, responsive App Shell (Navbar + Admin Sidebar).
- **TDD Tests:**
  - *Unit:* `CartContext.test.jsx` (add, increment, decrement, remove, stock cap), `api.test.js` (attaches CSRF header, never touches `localStorage`).
  - *Integration:* `AuthRouting.test.jsx` with MSW (redirects unauthenticated users, blocks non-admins from `/admin`).
- **Security Agent Red-Team Focus:** Any token in `localStorage`/`sessionStorage`, exposed `VITE_*` secrets, `sourcemap` exposure in Vite config, CSRF header omission.

### Phase 9: Frontend Public & Auth Pages (Pages 1–6, One by One)
Each page built **one at a time** (waiting for your prompt/assets direction), with TDD unit + MSW integration tests + accessibility checks:
1. **Page 1:** Home / Storefront Landing (`/`)
2. **Page 2:** Product Catalog (`/products` — search, category filter, pagination)
3. **Page 3:** Product Detail (`/products/:id` — stock status, quantity, add to cart)
4. **Page 4:** Register & Email Verification (`/register`, `/verify-email`)
5. **Page 5:** Login & MFA Verification (`/login`)
6. **Page 6:** Forgot & Reset Password (`/forgot-password`, `/reset-password`)

### Phase 10: Frontend Customer / User Panel Pages (Pages 7–11, One by One)
Built **one at a time** with your prompt/assets direction, TDD unit + MSW integration tests + accessibility checks:
7. **Page 7:** User Dashboard (`/dashboard`)
8. **Page 8:** Shopping Cart & Checkout (`/cart`)
9. **Page 9:** Order History (`/orders`)
10. **Page 10:** Order Detail & Status Timeline (`/orders/:id`)
11. **Page 11:** Profile, Password & MFA Settings (`/profile`)

### Phase 11: Frontend Admin Panel Pages (Pages 12–16, One by One)
Built **one at a time** with your prompt/assets direction, TDD unit + MSW integration tests + accessibility checks:
12. **Page 12:** Admin Dashboard & Sales Statistics (`/admin` — KPI cards + `recharts` charts)
13. **Page 13:** Admin Product Management CRUD & Image Upload (`/admin/products`)
14. **Page 14:** Admin Category Management CRUD (`/admin/categories`)
15. **Page 15:** Admin Order Management & Status Updates (`/admin/orders`)
16. **Page 16:** Admin User Management (`/admin/users`)

### Phase 12: End-to-End Verification, Full Security Audit & Production Readiness
- **Deliverables & Checks:**
  - Run full backend & frontend test suites (`vitest`)
  - Live Chrome DevTools browser verification (`browser-testing-with-devtools`) across key Customer + Admin flows
  - WCAG 2.2 AA accessibility audit (`accessibility-engineering` / `axe-core`)
  - `npm audit` across `server/` and `client/`
  - Production build (`vite build`) verifying `dist/` contains zero `.map` source maps and zero server secrets
  - Clean commit & push to `Humaam-04-06/MERN-Application` (private)
