# Skillora | The End of the PDF Resume

Skillora is a next-generation technical hiring platform designed to replace traditional PDF resumes with raw, provable execution. Candidates solve real-world coding challenges in secure sandboxes, and employers evaluate them based purely on their architectural decisions, performance, and code quality.

## 🚀 Tech Stack

- **Frontend Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **Routing**: React Router v6
- **Styling**: Tailwind CSS (Custom stark, brutalist, high-contrast monochrome aesthetic)
- **Authentication**: Clerk (Unified Auth with Virtual Routing)
- **Animations**: Framer Motion
- **Performance & SEO**: React Helmet Async
- **Payments**: Paystack (via inline script)
- **Application API**: FastAPI with SQLite
- **Challenge uploads**: Dedicated UploadThing service

## 🏗 Architecture & Core Flows

### 1. Unified Authentication (`/auth` & `/dashboard`)
Clerk provides authentication and session tokens. The backend verifies each token and grants employer access only to Clerk user IDs configured in `EMPLOYER_CLERK_IDS`; browser-controlled metadata is not an authorization source.
- **Virtual Routing**: Clerk's `<SignIn>` and `<SignUp>` components use `routing="virtual"` to keep authentication in the Skillora experience.
- **The Role Router**: Users may select Candidate. Employer access requires approval and an allowlisted Clerk user ID before the backend grants the role.

### 2. Isolated Portals
The frontend uses role metadata for display only. FastAPI independently checks the server-stored role and resource ownership on protected requests:
- **Candidate Portal (`/candidate`)**: Where developers browse public challenges, execute code in the sandbox, and build their verified profile.
- **Employer Dashboard (`/employer`)**: Where hiring teams manage candidate pipelines, review raw sandbox execution metrics, and handle billing.
- **Protected Routes**: Custom `<CandidateProtectedRoute>` and `<EmployerProtectedRoute>` wrappers intercept unauthorized cross-portal navigation and present an "Access Denied" screen.

### 3. Landing Page Aesthetic
The landing page implements a "High-End Editorial / Cyber" aesthetic.
- **Typography**: Heavy use of the 'Syne' and 'Plus Jakarta Sans' fonts for a magazine cover feel.
- **Parallax**: A butter-smooth Javascript-driven parallax engine built with Framer Motion (`useScroll` & `useTransform`) to prevent CSS jitter.
- **Layout**: Brutalist grid structures, intense contrast, and static noise filters.

## 🛠 Setup & Installation

### Prerequisites
- Node.js (v18+)
- Python (3.10+)
- A Clerk Account & API Keys

### Environment Variables
Copy `.env.example` to `.env` in the root directory and configure your Clerk instance:
```env
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_ISSUER=https://your-instance.clerk.accounts.dev
CLERK_JWKS_URL=https://your-instance.clerk.accounts.dev/.well-known/jwks.json
CLERK_AUTHORIZED_PARTIES=http://localhost:5173
```

### Running Locally
1. Clone the repository and navigate into the directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
4. Install and start the FastAPI application API in a separate terminal:
   ```bash
   python -m pip install -r skillora-backend/requirements.txt
   npm run backend:python
   ```
   The application API runs on port `8080`. Employer profiles, candidate unlocks, challenges, and leaderboard data are served by FastAPI.
5. Build for production:
   ```bash
   npm run build
   ```

Challenge file uploads use the separate `upload-server` UploadThing integration on port `3001`.

## Deploying Online

### Single Vercel project with Services

The root `vercel.json` configures the Vite frontend, FastAPI API, and UploadThing Express service as Vercel Services. Deploy the repository from its root; `/api/uploadthing` routes to the upload service, other `/api` paths route to the API, and all remaining paths route to the frontend. The frontend defaults API and upload requests to these same-origin paths, so `VITE_API_BASE_URL` and `VITE_UPLOADTHING_API_URL` are optional for this setup.

Set `VITE_CLERK_PUBLISHABLE_KEY` for the frontend and configure the required production secrets and database variables for the backend and upload services in Vercel. Keep server secrets out of `VITE_*` variables.

### Alternative: Vercel frontend with Render services

For a separate frontend project on Vercel and backend services on Render, set the Vercel project root directory to the repository root and configure:

1. In Vercel, import the repository and use the repository root as the project root directory. Use `npm run build` and `dist` as the output directory.
2. Set these Vercel environment variables:
   - `VITE_CLERK_PUBLISHABLE_KEY`: your Clerk **production** publishable key.
   - `VITE_API_BASE_URL`: the public URL of the Render `skillora-api` service.
   - `VITE_UPLOADTHING_API_URL`: the Render `skillora-upload` URL followed by `/api/uploadthing`.
3. In Render, create a Blueprint using `render.yaml`. Set `CORS_ORIGINS` on both services to the exact Vercel site origin (for example, `https://your-site.vercel.app`).
4. Add `UPLOADTHING_SECRET` and `UPLOADTHING_APP_ID` to the Render `skillora-upload` service. Set `PAYSTACK_SECRET_KEY` and `PAYSTACK_CALLBACK_URL` on `skillora-api`; the callback must be the exact HTTPS frontend URL ending in `/payment/return`. Configure the Paystack webhook to call `https://<skillora-api-host>/api/webhook/paystack` and use the same server-side secret. `PAYMENTS_ENABLED` defaults to `false`; only enable it after testing Paystack end-to-end and replacing employer placeholder contact data. Keep the Paystack secret in Render, not in Vercel or source control.
5. Set `CLERK_ISSUER`, `CLERK_JWKS_URL`, and `CLERK_AUTHORIZED_PARTIES` on both Render services. Use the exact issuer and JWKS URL from your Clerk instance, and include the production Vercel origin in authorized parties.
6. Create the least-privilege PostgreSQL runtime role before starting the API:
   - Before starting the API service, set `DATABASE_ADMIN_URL` to the database owner's URL and `SKILLORA_APP_DB_PASSWORD` to a generated password of at least 32 characters in your local secret environment, then run `python skillora-backend/setup_postgres_role.py`.
   - Set Render `DATABASE_URL` to the resulting `skillora_app` connection URL. Keep `DATABASE_ADMIN_URL` restricted to schema maintenance and migration; never use the owner URL as the runtime `DATABASE_URL`.
7. Require second-factor authentication in the Clerk Dashboard. Both services enforce the verified second-factor age in Clerk's session token.
8. Add approved employer Clerk user IDs to `EMPLOYER_CLERK_IDS` on both Render services. The default empty list grants no employer accounts.
9. To copy local SQLite candidates, challenges, and profiles to hosted PostgreSQL, set `DATABASE_ADMIN_URL` in your local secret environment and run `python skillora-backend/migrate_sqlite_to_postgres.py` from `skillora-frontend`. Run it once; it is safe to rerun without overwriting existing rows. Placeholder unlock records and custom-password accounts are intentionally not migrated.

The API uses SQLite locally and PostgreSQL in production. Production requires separate admin and least-privilege runtime database URLs; startup enables and forces row-level security, and rejects a runtime database role that owns protected tables or can bypass RLS. The Blueprint uses Render's free plans to avoid unexpected charges; free web services sleep while idle, and free PostgreSQL databases expire after 30 days. Upgrade the database before relying on it for durable production data.

Protected API routes validate Clerk RS256 session JWTs, authorized parties, and MFA; enforce the server-stored account role; and isolate employer-owned rows with PostgreSQL RLS. UploadThing credentials stay server-side; uploads require an approved employer session and accept only bounded PNG, JPEG, WebP, or PDF attachments. API and upload requests are rate-limited in each service process; use a shared limiter before scaling to multiple instances. Candidate unlock contacts are still prototype placeholders and must be replaced with consented, real data before hiring use.

Clerk remains responsible for password storage and hashing; Skillora does not expose a custom password login. Session tokens are obtained from Clerk in memory and sent as bearer headers, not copied into local storage. Paystack checkouts are initialized server-side using the role-specific catalog; the API verifies the transaction amount, currency, reference, and metadata before recording a unique ledger entry and granting credits. The signed webhook uses the same idempotent fulfillment path. Credit spending for profile and premium challenge unlocks is enforced by the API. Enable `PAYMENTS_ENABLED` only after a test-mode checkout and webhook have both been verified. Keep `PAYSTACK_SECRET_KEY` server-side. Vercel serves a restrictive Content Security Policy and disables source maps.

## 📈 Performance Optimizations
- **Code Splitting**: Heavy components like the Candidate Portal and Employer Dashboard are lazy-loaded via `React.lazy()` and `<Suspense>` to ensure the initial landing page bundle remains extremely lightweight.
- **SEO Metadata**: `react-helmet-async` is implemented for dynamic Open Graph tags and JSON-LD structured data.
