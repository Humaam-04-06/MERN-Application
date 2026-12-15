# STOW — Smart Inventory & Order Management System

**Live Website:** [https://mern-application-xi.vercel.app/](https://mern-application-xi.vercel.app/)

STOW is a full-stack **MERN** (MongoDB, Express, React, Node.js) Smart Inventory and Order Management System. It pairs a public storefront and customer portal with a role-protected administrator console, real-time stock tracking, SMTP email notifications, PDF invoice downloads, Cloudinary image uploads, and optional OAuth / Two-Factor Authentication (TOTP).

---

## Features

### Customer Storefront & Workspace
- **Product Catalog (`/products`, `/products/:id`):** Search products by name, filter by category, check live stock availability, and inspect detailed product cards.
- **Shopping Cart & Checkout (`/cart`):** Add items, adjust quantities within available inventory, and place orders with server-side stock reservation.
- **Order History & PDF Invoices (`/orders`, `/orders/:id`):** Track order statuses (`Pending`, `Processing`, `Shipped`, `Delivered`, `Cancelled`) and download themed PDF invoices generated via PDFKit.
- **Customer Dashboard & Profile (`/dashboard`, `/profile`):** View recent orders and account metrics, update personal details and avatar photo, change password, and manage TOTP 2FA.

### Admin Console (`/admin`)
- **Analytics Dashboard (`/admin`):** Total registered users, active products, order volume, breakdown of pending/completed/cancelled orders, and sales statistics.
- **Product Management (`/admin/products`):** Create, edit, search, filter, and delete inventory items with Cloudinary image uploads (`JPEG`, `PNG`, `WebP`).
- **Category Management (`/admin/categories`):** Full CRUD for product categories with automatic product count protection.
- **Order Management (`/admin/orders`):** Inspect customer order details and transition order statuses with automated email notifications.
- **User Management (`/admin/users`):** View registered users, toggle account active/inactive status, and remove accounts when needed.

### Authentication, Email & Security
- **Account Flows:** Email/password signup with verification link (`/verify-email`), forgot/reset password (`/forgot-password`, `/reset-password`), and optional **Google** & **GitHub** OAuth sign-in.
- **SMTP Email Integration (Nodemailer):** Sends HTML-formatted emails for account verification, verification confirmation/welcome, password reset links, password change notices, order confirmations, and order status updates.
- **Security Hardening:** `HttpOnly` JWT cookies, double-submit CSRF protection (`/api/csrf-token`), Helmet CSP headers, strict origin-allowlist CORS, rate limiting, Zod schema validation, `bcryptjs` password hashing, and AES-encrypted TOTP secrets.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite, Tailwind CSS v4, React Router, TanStack Query, Axios, GSAP, Three.js, Motion, SweetAlert2, Sonner |
| **Backend** | Node.js, Express, Mongoose (MongoDB), Zod, `jsonwebtoken`, `bcryptjs`, `otplib`, Multer, Cloudinary, PDFKit, Nodemailer, Helmet, Pino |
| **Testing** | Vitest, React Testing Library, MSW, Supertest |
| **Deployment** | Vercel (Static Vite SPA + Serverless Express handler at `api/index.mjs`) |

---

## Project Structure

```text
.
├── api/                  # Vercel serverless entrypoint wrapping Express app
├── client/               # React + Vite frontend
│   ├── public/           # Favicons, theme initializer, and catalog assets
│   ├── src/              # Pages, components, context, hooks, and API client
│   └── tests/            # Frontend unit & integration tests
├── server/               # Express + Mongoose backend
│   ├── src/              # Config, middleware, domain modules, utils, seed scripts
│   ├── tests/            # Backend unit & integration tests
│   └── .env.example      # Environment variable template (safe placeholders)
├── scripts/              # Dev startup helper (waits for API health before Vite)
├── docker-compose.yml    # Optional local MongoDB 7 + Mailpit SMTP sandbox
├── package.json          # Root scripts
└── vercel.json           # Vercel routing, cache headers, and build config
```

---

## Getting Started (Local Development)

### 1. Prerequisites
- **Node.js** 20+ and **npm**
- **MongoDB** (either [MongoDB Atlas](https://www.mongodb.com/atlas) or local Docker via `docker-compose.yml`)

### 2. Install Dependencies
```bash
npm install
npm run install:all
```

### 3. Configure Environment Variables
Copy `server/.env.example` to `server/.env` and fill in your own values (never commit `server/.env`):

```bash
cp server/.env.example server/.env
```

Key environment variables in `server/.env`:
- **Database & App:** `NODE_ENV`, `PORT` (`5000`), `TRUST_PROXY` (`0` locally, `1` behind proxies), `MONGODB_URI`, `CLIENT_URL` (`http://localhost:5173`)
- **Security Secrets (min 32 characters each, distinct):** `JWT_SECRET`, `JWT_EXPIRES_IN` (e.g. `30d`), `CSRF_SECRET`, `MFA_ENCRYPTION_KEY`
- **SMTP Email:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- **Cloudinary Uploads (optional locally, required for product/avatar uploads):** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **OAuth (optional):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `OAUTH_CALLBACK_BASE_URL`

### 4. Optional Local MongoDB & Mailpit (Docker)
If you want a local MongoDB instance and local email testing UI instead of cloud services:
```bash
docker compose up -d
```
- MongoDB listens on `127.0.0.1:27017`
- Mailpit SMTP listens on `127.0.0.1:1025` with web inbox at `http://localhost:8025`

### 5. Seed Initial Data (Optional)
Create or update the administrator account by supplying credentials via environment variables (no default admin password is stored in source code):
```bash
ADMIN_NAME="STOW Admin" ADMIN_EMAIL="admin@example.com" ADMIN_PASSWORD="YourStrongPassword123" npm run seed:admin
```
To populate sample categories and products:
```bash
npm --prefix server run seed:catalog
```

### 6. Start Development Servers
```bash
npm run dev
```
- **Frontend:** `http://localhost:5173`
- **Backend API:** `http://localhost:5000` (health check: `GET /api/health`)

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start backend API and wait for `/api/health` before launching Vite client |
| `npm run dev:server` | Start backend server in watch mode |
| `npm run dev:client` | Start Vite frontend dev server |
| `npm run build` | Build production frontend bundle (`client/dist`) |
| `npm test` | Run backend and frontend test suites (`vitest`) |
| `npm run seed:admin` | Create/promote an admin user from `ADMIN_*` environment variables |
| `npm --prefix server run seed:catalog` | Seed starter categories and catalog items |

---

## API Routes Overview

All API endpoints are mounted under `/api`:
- `GET /api/health` — Service health & uptime status
- `GET /api/csrf-token` — Issues CSRF protection cookie & token
- `/api/auth` — Registration, email verification, login, logout, OAuth, password reset, MFA
- `/api/categories` — Public category listing and admin category CRUD
- `/api/products` — Public catalog search/filter and admin product CRUD with image upload
- `/api/orders` — Customer checkout, order history, PDF invoice export, admin order updates
- `/api/users` — Profile management, avatar upload, password change, admin user controls
- `/api/admin` — Admin dashboard metrics and sales analytics

---

## Deploying to Vercel

This repository is pre-configured for Vercel via `vercel.json`:
1. Import the repository into Vercel with the root directory `.`
2. Configure all required environment variables (`MONGODB_URI`, `CLIENT_URL`, `JWT_SECRET`, `CSRF_SECRET`, `MFA_ENCRYPTION_KEY`, SMTP, Cloudinary, and OAuth callbacks if enabled) directly in Vercel Project Settings.
3. Deploy — Vercel builds `client/dist` via `npm --prefix client run build` and routes `/api/*` requests to `api/index.mjs`.
