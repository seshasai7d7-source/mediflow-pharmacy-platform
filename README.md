# MediFlow Pharmacy Platform

> **Prototype Disclaimer:** MediFlow is an ongoing software development project and portfolio showcase prototype. It is **not a production pharmacy application** and has not undergone clinical, regulatory, or production-readiness validation. Do not use it to process real patient data, real prescriptions, payments, or live clinical dispensing. Public demonstrations use synthetic data only.

MediFlow is a full-stack pharmacy ordering, prescription-review, and inventory management platform built with **FastAPI**, **PostgreSQL**, **SQLAlchemy**, **React 19**, **TypeScript**, and **Google Gemini**.

The project demonstrates three role-separated workflows (**Customer**, **Pharmacist**, and **Admin**), AI-assisted prescription extraction with mandatory pharmacist verification, customer consent for generic substitution, inventory reservation, refill plan management, and audit logging.

The application is publicly deployed as a demonstration environment and continues to be developed and improved.

## Live Demo

| Component | URL |
|---|---|
| Public Application | https://mediflow-pharmacy-platform.vercel.app |
| Backend API | https://mediflow-api-1c0f.onrender.com |
| Swagger API Documentation | https://mediflow-api-1c0f.onrender.com/docs |
| Backend Health | https://mediflow-api-1c0f.onrender.com/api/v1/health |
| Database Readiness | https://mediflow-api-1c0f.onrender.com/api/v1/ready |

Public registration creates customer accounts only. Pharmacist and administrator accounts are provisioned separately and are not available through public registration.

## Architecture Overview

### Public Deployment Architecture

The public demonstration uses a decoupled architecture:

```text
                 Public Users
                      |
                      v
             Vercel Frontend
          React 19 + TypeScript
                      |
               HTTPS / JSON
                      |
                      v
              Render Backend
               FastAPI API
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
       Neon       Supabase      Gemini
    PostgreSQL    Storage        API
                 (Private)    (AI Drafts)
```

### Technology Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, and React Router.
- **Backend:** FastAPI with Pydantic validation, SQLAlchemy ORM, and role-based access control.
- **Database:** PostgreSQL with Alembic-managed migrations.
- **Authentication:** JWT using HS256 and Argon2 password hashing.
- **AI Integration:** Google Gemini for draft prescription extraction.
- **File Storage:** Supabase private object storage for uploaded prescription documents.
- **Testing:** Pytest, HTTPX, and isolated SQLite test databases.

### Application Responsibilities

- **Frontend:** Handles role-based navigation, form validation, and API communication through `VITE_API_BASE_URL`.
- **Backend:** Enforces authentication, role-based authorization, request validation, inventory transactions, and audit logging.
- **AI Integration:** Uses Gemini (`gemini-2.5-flash`) to extract draft medicine information from uploaded prescription files. AI output is never treated as medical advice or automatic approval. Pharmacist review is mandatory.
- **Storage:** Stores prescription documents privately. Production storage credentials remain on the backend and are never exposed to the frontend.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, Lucide Icons |
| Backend | Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2.0 |
| Database | PostgreSQL 16, SQLite for automated tests |
| Migrations | Alembic |
| Authentication | PyJWT (HS256), pwdlib (Argon2) |
| AI Extraction | Google GenAI SDK, Gemini 2.5 Flash |
| File Validation | pypdf, Pillow |
| File Storage | Supabase private Storage |
| Testing | Pytest, HTTPX |
| Deployment | Vercel, Render, Neon, Supabase |

## Feature Overview

### Customer Workflow

1. **Registration and Sign In:** Public registration creates customer accounts through `POST /api/v1/auth/register`.
2. **Medicine Catalogue:** Search active medicines and view store-level unreserved availability through `GET /api/v1/inventory/catalogue`.
3. **Prescription Upload:** Upload PDF, JPG, or PNG prescription files up to 10 MB through `POST /api/v1/prescriptions/upload`.
4. **Substitution Consent:** Review generic substitution proposals and approve or decline them through the substitution-request endpoints.
5. **Order Placement and Tracking:** Place orders from pharmacist-approved prescriptions and track order status.
6. **Refill Plans and Requests:** Create refill plans, pause/resume/cancel them, and submit refill requests when eligible.

### Pharmacist Workflow

1. **Prescription Review Queue:** View pending uploaded prescriptions.
2. **Secure Prescription Viewing:** Access original prescription documents through a pharmacist-restricted file endpoint.
3. **AI Draft Verification:** Inspect extracted medicine information and manually select or verify medicines, quantities, and dosages.
4. **Schedule Restrictions:** Prevent approval of restricted Schedule X, NARCOTIC, and UNKNOWN medicine categories.
5. **Generic Substitution:** Propose alternatives and wait for customer consent before using a substitute.
6. **Prescription Approval or Rejection:** Submit the final pharmacist review.
7. **Order Lifecycle Management:** Manage orders through confirmed, preparing, ready, dispatched, delivered, or cancelled states.
8. **Refill Review:** Review and approve or reject refill plans and refill requests.

### Admin Workflow

1. **Platform Overview:** View aggregate counts of users, stores, orders, prescriptions, and inventory.
2. **Store Management:** Create stores, search, filter, and update store information.
3. **User Management:** Search users by role and status and manage account roles and activation status.
4. **Inventory CSV Import:** Import store-level inventory through CSV with transactional validation and rollback.

## AI Prescription Extraction

- **Model:** Google Gemini (`gemini-2.5-flash`).
- **Integration:** Google GenAI SDK.
- **Input:** Validated prescription PDF or image uploads.
- **Output:** Structured draft extraction validated using Pydantic schemas.

### Safety Controls

- AI extraction is a draft only.
- `needs_manual_review` is always forced to `true`.
- Extracted information is stored as unverified data.
- Missing Gemini configuration or API failures do not automatically approve prescriptions.
- A pharmacist must verify and approve every prescription before ordering.
- AI extraction is not medical advice and does not authorize dispensing.

## Prescription Storage and Security

The application supports local storage during development and private Supabase Storage for the public deployment.

Security controls include:

- Private Supabase bucket.
- No public access to prescription files.
- Backend-only service role credentials.
- Server-generated document keys.
- File type and content validation.
- Maximum upload size of 10 MB.
- Pharmacist-only secure prescription viewing.
- Private, no-store response caching for protected prescription documents.

Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code or commit real credentials.

## Database Overview

PostgreSQL stores persistent application state. Database schema changes are managed using Alembic migrations.

Core tables include:

- `users` — Customer, pharmacist, and admin accounts.
- `stores` — Pharmacy store information and coordinates.
- `medicines` — Medicine catalogue and schedule categories.
- `inventory` — Store-level available and reserved quantities.
- `prescriptions` and `prescription_items` — Uploaded document metadata, AI drafts, review status, and verified medicines.
- `generic_substitution_requests` — Pharmacist proposals and customer decisions.
- `orders` and `order_items` — Customer orders, assigned stores, status, and line items.
- `refill_plans` and `refill_requests` — Recurring refill schedules and requests.
- `audit_logs` — Application action history.

Inventory constraints enforce `reserved_quantity <= available_quantity`.

The public demonstration uses a separate Neon database. It is independent of the local PostgreSQL development database.

## Project Structure

```text
mediflow-pharmacy-platform/
|
+-- backend/
|   +-- alembic/                 # Database migrations
|   +-- app/
|   |   +-- api/v1/              # FastAPI route modules
|   |   +-- core/                # Configuration, JWT, RBAC
|   |   +-- db/                  # Database engine and sessions
|   |   +-- models/              # SQLAlchemy models
|   |   +-- schemas/             # Pydantic schemas
|   |   +-- services/            # Business and integration services
|   +-- tests/                   # Automated backend tests
|   +-- requirements.txt
|   +-- .env.example
|
+-- frontend/
|   +-- src/
|   |   +-- auth/
|   |   +-- components/
|   |   +-- lib/
|   |   +-- pages/
|   +-- package.json
|   +-- .env.example
|
+-- docs/
|   +-- public-deployment.md     # Public deployment guide
|
+-- docker-compose.yml
+-- README.md
+-- deployment.md                # Existing local deployment guide
+-- TDD.pdf                      # Original test documentation
```

## Local Setup and Development

### Prerequisites

- Python 3.14
- Node.js 20 or later
- npm
- Docker Desktop with Docker Compose
- Git

### 1. Start PostgreSQL

From the repository root:

```powershell
docker compose up -d db
docker compose ps
```

Wait until `mediflow-postgres` reports healthy.

The local PostgreSQL service uses:

- Host: `localhost`
- Port: `5433`
- Database: `mediflow`
- User: `mediflow`

### 2. Configure the Backend

Copy the example environment file:

```powershell
Copy-Item backend\.env.example backend\.env
```

Configure the local database URL, JWT secret, and optional Gemini and Supabase settings in `backend/.env`.

Example local configuration:

```env
APP_NAME=MediFlow API
APP_ENV=development
ENABLE_DEV_AUTH=false
API_V1_PREFIX=/api/v1
DATABASE_URL=postgresql+psycopg://mediflow:local_dev_only_change_me@localhost:5433/mediflow
FRONTEND_ORIGINS=http://localhost:5173

JWT_SECRET_KEY=replace_with_a_long_random_secret
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30

GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash

SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_BUCKET_NAME=mediflow-prescriptions
```

Use your own local development credentials. Never commit `.env` files or production secrets.

### 3. Install and Start the Backend

```powershell
cd backend
py -3.14 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

Backend endpoints:

| Endpoint | URL |
|---|---|
| API Root | http://127.0.0.1:8000/ |
| Swagger | http://127.0.0.1:8000/docs |
| ReDoc | http://127.0.0.1:8000/redoc |
| Health | http://127.0.0.1:8000/api/v1/health |
| Readiness | http://127.0.0.1:8000/api/v1/ready |

### 4. Configure and Start the Frontend

Open a second PowerShell terminal.

```powershell
cd frontend
npm install
```

Optionally create the local frontend environment file:

```powershell
Copy-Item .env.example .env
```

Start the development server:

```powershell
npm run dev
```

Open:

http://localhost:5173

The frontend uses `VITE_API_BASE_URL` to locate the backend API.

## Testing and Verification

### Backend Automated Tests

The backend test suite uses an isolated SQLite database and mocked external services where applicable.

Run:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

Latest recorded regression result: **263 passed, 1 warning**.

This is the latest previously verified result, not a claim that the test suite was rerun as part of this documentation update.

### Frontend Production Build

```powershell
cd frontend
npm run build
```

The build runs TypeScript compilation and Vite production bundling. Output is generated in `frontend/dist/`.

### Verification Coverage

- Backend automated regression tests completed.
- Frontend production build verified.
- Local customer, pharmacist, and admin acceptance workflows tested.
- Public deployment customer-side smoke test completed, including registration, login, dashboard, medicine catalogue, and prescriptions.
- Public pharmacist/admin workflows have not been independently reverified as part of the public deployment smoke test.

## Public Deployment

The public demonstration is deployed using free-tier services:

| Service | Responsibility |
|---|---|
| Vercel | React frontend hosting |
| Render | FastAPI backend hosting |
| Neon | Managed PostgreSQL database |
| Supabase | Private prescription document storage |
| Google Gemini | AI-assisted draft extraction |

For deployment configuration, environment variables, health checks, and operational notes, see:

**[Public Deployment Guide](docs/public-deployment.md)**

The original `deployment.md` local deployment guide is retained separately.

## Known Limitations

- **Prototype Only:** Not suitable for clinical or production pharmacy use.
- **No Payment Gateway:** Orders currently use a `total_amount` of `0.00`. Live UPI, card, COD, and payment reconciliation are not implemented.
- **Medicine Pricing:** A complete commercial pricing catalogue is outside the current prototype scope.
- **AI Reliability:** AI extraction can be incomplete or unavailable and always requires pharmacist verification.
- **Manual Refill Requests:** Automated background scheduling and SMS/WhatsApp notifications are not implemented.
- **Authentication:** OTP login and family/caregiver profiles are not implemented.
- **Free-Tier Hosting:** Public demo availability and response times depend on third-party free-tier service limits. Render free services may sleep when inactive.
- **No Real Patient Data:** All demonstration data must be synthetic.

## Security and Responsible Use

- Do not upload real prescriptions or patient information.
- Do not commit API keys, passwords, database URLs, JWT secrets, or service role keys.
- Do not expose backend secrets through Vite environment variables.
- Public registration is restricted to customer accounts.
- Privileged accounts must be provisioned through controlled administrative processes.
- Prescription documents must remain in private storage.
- AI output must never replace pharmacist review.

## Project Status

MediFlow is an actively maintained software project. Development focuses on improving workflows, testing, security, deployment reliability, and documentation.

The public deployment is intended for demonstration and portfolio evaluation, not real-world pharmacy operations.

---

**Built with FastAPI, React, PostgreSQL, and Google Gemini.**
