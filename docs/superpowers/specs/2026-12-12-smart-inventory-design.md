# Smart Inventory & Order Management System — Architecture & Design Spec

**Date:** 2026-12-12  
**Repository:** `Humaam-04-06/MERN-Application` (Private)  
**Stack:** MongoDB, Mongoose, Express.js, React.js (Vite + Tailwind CSS), Node.js, JWT (httpOnly cookies), bcryptjs, Nodemailer (SMTP), Multer + Cloudinary, Axios, Vitest + Supertest + `mongodb-memory-server`

---

## 1. System Overview & Goals

A centralized web-based **Smart Inventory & Order Management System** with two protected role-based interfaces:
- **User (Customer) Panel:** Register/verify email, secure login (with optional MFA), browse/search/filter products, manage cart, place orders (atomic stock deduction), view order history/details, and manage profile/password.
- **Admin Panel:** Sales & inventory dashboard, Product CRUD (with image uploads), Category CRUD, Order management & status lifecycle (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`), and User management (view, activate/deactivate, delete).
- **SMTP Email Engine (Nodemailer):** Sends transactional emails for all 6 required events (Signup verification, Verification confirmation, Forgot password, Password reset confirmation, Order placement confirmation, Order status update).

---

## 2. Approaches Considered

1. **Monorepo (`server/` + `client/`) with httpOnly Cookie Auth + TDD/Security Gates per Phase (Recommended)**
   - Clean separation between Express REST API (`server/`) and Vite React SPA (`client/`), sharing contract docs in one private GitHub repo.
   - Auth tokens live strictly in `httpOnly`, `SameSite=Lax`, `Secure` (prod) cookies — zero `localStorage` token storage.
   - Tests run fast and deterministically via `mongodb-memory-server` + Supertest + Vitest/React Testing Library + MSW.
2. **Server-Rendered Templates (EJS/Handlebars) or Next.js**
   - Rejected because assignment explicitly specifies MERN (`React.js` + `Express.js` + `Axios`).

---

## 3. Approved Libraries, Packages & Pre-Built Open-Source Ecosystem

Every dependency is chosen to satisfy assignment requirements, enforce security-by-design, and accelerate UI/UX quality using well-maintained open-source packages (no bloat, verified with `npm audit`).

### Backend (`server/`)
| Package / Repo | Purpose & Pre-Built Capability |
|---|---|
| `express`, `mongoose`, `dotenv` | Core Node/Express API & MongoDB ODM (`sanitizeFilter: true`) |
| `jsonwebtoken`, `bcryptjs` | JWT signing/verification & password hashing (12 salt rounds) |
| `nodemailer` | SMTP email transport for all 6 transactional emails |
| `multer`, `cloudinary`, `file-type` | Multipart image upload + Cloudinary storage + **magic-byte file verification** |
| `zod` | Boundary request/query/param & startup environment validation |
| `helmet`, `cors`, `hpp`, `cookie-parser` | CSP & security headers, strict CORS allowlist, HTTP parameter pollution protection, httpOnly cookie parsing |
| `express-rate-limit` | API throttling + strict brute-force protection on login/OTP/password reset |
| `otplib`, `qrcode` | Pre-built RFC 6238 TOTP MFA generation/verification + authenticator QR code alongside Email 6-digit OTP |
| `pino`, `pino-http` | Fast JSON structured logger with built-in redaction (`password`, `token`, `cookie`, `otp`, `smtpPass`) |
| `vitest`, `supertest`, `mongodb-memory-server` | Fast unit & real-DB integration testing with zero external MongoDB requirement |

### Frontend (`client/`)
| Package / Repo | Purpose & Pre-Built Capability |
|---|---|
| `react`, `react-dom`, `react-router-dom` | Core React SPA & client-side protected/admin routing |
| `axios` | API communication (`withCredentials: true`, automatic CSRF header & 401 handling) |
| `tailwindcss`, `@tailwindcss/vite` | Design-token styling (`tokens.css` + `base.css`) |
| **shadcn/ui** (`github.com/shadcn-ui/ui`) + `@radix-ui/react-*` + `class-variance-authority`, `clsx`, `tailwind-merge` | Pre-built WCAG-accessible UI primitives (Dialogs, Dropdowns, Tabs, Badges, Tables, Alerts, Sheets) with keyboard navigation & focus trapping |
| `lucide-react` | Consistent crisp vector icons (zero emoji icons) |
| `sonner` (`github.com/emilkowalski/sonner`) | Accessible toast notifications for cart, orders, auth, and admin mutations |
| `@tanstack/react-query` | Server-state caching, loading skeletons, optimistic updates & retries |
| `react-hook-form`, `@hookform/resolvers`, `zod` | Accessible form state & client validation aligned with backend Zod contracts |
| `recharts` | Pre-built responsive charts for Admin Dashboard sales & order statistics |
| `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`, `msw` | Component unit tests & realistic API integration tests |

### Local Dev Infrastructure (Optional Pre-Built Containers)
| Tool / Repo | Purpose |
|---|---|
| `mongo:7` (Docker) | Local MongoDB database (or user-provided MongoDB Atlas URI) |
| **Mailpit** (`github.com/axllent/mailpit`) | Pre-built local SMTP test server + web inbox (`localhost:8025`) to visually verify all 6 Nodemailer emails locally |

---

## 4. Security-by-Design Controls (Built Into Every Phase)

| Control | Implementation |
|---|---|
| **NoSQL / Query Injection** | Zod boundary validation on `req.body`/`req.query`/`req.params` + `mongoose.set('sanitizeFilter', true)` + strict Mongoose schemas + stripping `$`/`.` keys |
| **XSS Prevention** | React automatic escaping, `helmet` strict CSP (`default-src 'self'`), no `dangerouslySetInnerHTML`, output encoding in HTML email templates |
| **CSRF Protection** | `SameSite=Lax` cookies + Double-Submit CSRF token (`X-CSRF-Token` header verified against CSRF cookie on all state-changing routes) |
| **Token Storage** | Access + Refresh JWTs in `httpOnly` cookies ONLY — **zero tokens in `localStorage` or `sessionStorage`** |
| **JWT & Secrets** | Env-validated strong secrets (`>= 32` chars), startup fail-fast via Zod env schema, `server/.env` gitignored, zero secrets in `client/` (`VITE_*`) |
| **Password Hashing** | `bcryptjs` with cost factor `12` |
| **MFA (Multi-Factor Auth)** | 6-digit Email OTP + optional TOTP Authenticator (`otplib`) with hashed secret/OTP, expiry, and attempt limit |
| **RBAC & RLS / BOLA (IDOR)** | Server-side `requireAuth` + `requireActiveUser` + `requireRole('admin')` + query-level ownership filters (`{ _id, user: req.user.id }`) |
| **Rate Limiting** | `express-rate-limit` (general API limiter + strict auth/OTP/password-reset limiter: 10 req / 15 min) |
| **CORS** | Explicit `CLIENT_URL` allowlist with `credentials: true` (never `*`) |
| **File Upload Validation** | Multer memory storage + `file-type` magic-byte verification (JPEG/PNG/WebP only) + 2 MB size cap + Cloudinary/safe storage |
| **SSRF Protection** | No arbitrary user-supplied URL fetching; if external URLs/webhooks are ever added, strict HTTPS allowlist + private/loopback/link-local IP blocking |
| **Hook / Token Signatures** | HMAC-SHA256 verification helper for signed webhook payloads & SHA-256 hashed single-use verification/reset tokens stored in MongoDB |
| **Source Maps & Logs** | Vite `build.sourcemap: false`; Pino logger redacting `password`, `token`, `cookie`, `authorization`, `otp`, `smtpPass` |
| **Default Credentials** | No hardcoded weak defaults; seed script reads admin credentials from env or generates strong one-time credentials |
| **Dependency Hygiene** | `npm audit` run and triaged on every phase |

---

## 5. Complete Frontend Page Inventory (16 Pages Total)

Every frontend page will be built **one by one** in dedicated frontend phases so you can provide visual direction, prompts, or assets per page.

### A. Public & Authentication Pages (6 Pages)
1. **Home / Storefront Landing Page** (`/`) — Hero, featured categories/products, quick search entry, call-to-action.
2. **Product Catalog Page** (`/products`) — Full product grid, live search by name, category filter, price/availability filters, pagination.
3. **Product Detail Page** (`/products/:id`) — Product imagery, description, price, live stock badge, quantity selector, "Add to Cart".
4. **Register & Email Verification Page** (`/register`, `/verify-email`) — Account registration form + verification link landing/status & resend option.
5. **Login & MFA Verification Page** (`/login`) — Email/password login + conditional 6-digit Email OTP / TOTP MFA verification step.
6. **Forgot & Reset Password Page** (`/forgot-password`, `/reset-password`) — Request reset email + set new password via token link.

### B. Customer / User Panel Pages (5 Pages)
7. **User Dashboard Overview Page** (`/dashboard`) — Welcome summary, recent orders snapshot, account verification/MFA status, quick links.
8. **Shopping Cart & Checkout Page** (`/cart`) — Line items, quantity increment/decrement, item removal, stock validation, shipping details, place order.
9. **Order History Page** (`/orders`) — Paginated list of user's past orders with status badges & filter.
10. **Order Detail Page** (`/orders/:id`) — Line-by-line items, pricing breakdown, shipping info, live status timeline (`Pending` → `Processing` → `Shipped` → `Delivered` / `Cancelled`).
11. **Profile & Security Settings Page** (`/profile`) — View/update name & contact details, change password, configure MFA (Email OTP / TOTP).

### C. Admin Panel Pages (5 Pages)
12. **Admin Dashboard & Analytics Page** (`/admin`) — KPI cards (Total Users, Total Products, Total Orders, Pending/Completed/Cancelled counts) + Recharts sales statistics charts.
13. **Admin Product Management Page** (`/admin/products`) — Search/filter table, Create/Edit Product dialog (with image upload), Delete confirmation, stock levels.
14. **Admin Category Management Page** (`/admin/categories`) — Create, list, edit, and delete product categories.
15. **Admin Order Management Page** (`/admin/orders`) — View all customer orders, inspect order & customer details, update order status (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`) triggering customer notification email.
16. **Admin User Management Page** (`/admin/users`) — View all registered users, inspect individual user details, activate/deactivate accounts, delete accounts.

*(Total: **16 Pages** — 6 Public/Auth + 5 User Panel + 5 Admin Panel.)*
