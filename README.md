# MediFlow Pharmacy Platform

> **Prototype Disclaimer:** MediFlow is an internship take-home assignment and portfolio showcase prototype. **It is NOT a production pharmacy application.** Do not use it to process real patient data, real prescriptions, or live clinical dispensing. All demonstrations use synthetic data only.

MediFlow is a full-stack pharmacy ordering, prescription-review, and inventory management prototype built with **FastAPI**, **PostgreSQL**, **SQLAlchemy**, **React 19**, **TypeScript**, and **Google Gemini**.

It demonstrates three role-separated workflows (**Customer**, **Pharmacist**, and **Admin**), AI-assisted prescription extraction with mandatory pharmacist verification, customer consent for generic substitution, atomic inventory reservation, refill plan management, and audit logging.

---

## Architecture Overview

MediFlow uses a decoupled client–server architecture:

```text
Customer / Pharmacist / Admin (Browser)
  │
  ▼  React 19 + TypeScript + Vite + Tailwind CSS v4
  │  (Role-protected routes, sessionStorage JWT)
  │
  ▼  HTTP / JSON + Multipart Form Data (/api/v1/*)
  │
FastAPI Backend
  ├── Authentication & RBAC (JWT HS256, Argon2 password hashing)
  ├── API Routers (auth, prescriptions, pharmacist, orders, inventory, stores, refills, admin, health)
  ├── Business Services (order_service, inventory_service, refill_service, prescription_storage)
  └── AI Extraction Service (Google Gemini API — draft extraction only)
  │
  ▼  SQLAlchemy 2.0 ORM + Alembic Migrations
  │
PostgreSQL 16 (Docker Compose) / In-Memory SQLite (Pytest)
```

- **Frontend:** Handles role-based UI navigation, form validation, and API communication via `VITE_API_BASE_URL`.
- **Backend:** Enforces authentication, role-based access control (RBAC), request validation, transactional inventory reservation/release, and audit logging.
- **AI Integration:** Uses Google Gemini (`gemini-2.5-flash`) to extract draft medicine data from uploaded prescription PDFs/images. AI output is **never** treated as medical advice or automatic approval—a pharmacist must review and approve every prescription.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, Lucide Icons |
| Backend | Python 3.14, FastAPI, Pydantic v2, SQLAlchemy 2.0 |
| Database | PostgreSQL 16 (local runtime), SQLite (automated tests) |
| Migrations | Alembic |
| Authentication & Security | PyJWT (`HS256`), `pwdlib` (Argon2) |
| AI Extraction | Google GenAI SDK (`google-genai`, `gemini-2.5-flash`) |
| File Validation | `pypdf`, `Pillow` |
| Testing | Pytest, HTTPX |
| Infrastructure | Docker Compose |

---

## Feature Overview

### Customer Workflow
1. **Register & Sign In:** Public registration creates `customer` accounts (`POST /api/v1/auth/register`). Development demo login (`POST /api/v1/auth/dev-login`) is available only when `APP_ENV=development` and `ENABLE_DEV_AUTH=true`.
2. **Browse Medicine Catalogue:** Search active medicines and view store-level unreserved availability (`GET /api/v1/inventory/catalogue`) without exposing internal inventory IDs or reserved stock.
3. **Upload Prescription:** Upload synthetic prescription files (PDF, JPG, PNG up to 10 MB) via `POST /api/v1/prescriptions/upload`. Files are validated by magic bytes/content and stored with server-generated UUID keys.
4. **Substitution Consent:** View generic substitution proposals (`GET /api/v1/prescriptions/substitution-requests`) showing both original and proposed medicine names, and approve or decline once (`POST /api/v1/prescriptions/substitution-requests/{id}/decision`).
5. **Place & Track Orders:** Place an order from a pharmacist-approved prescription (`POST /api/v1/orders`) with optional geolocation for nearest-store selection, and track order status (`GET /api/v1/orders`).
6. **Refill Plans & Requests:** Create refill plans on approved prescriptions, pause/resume/cancel plans, and submit refill requests when due.

### Pharmacist Workflow
1. **Prescription Review Queue:** View pending `uploaded` prescriptions (`GET /api/v1/pharmacist/prescriptions/queue`).
2. **Secure Prescription Viewing:** View the original uploaded PDF/image inline (`GET /api/v1/pharmacist/prescriptions/{id}/file`)—strictly restricted to the `pharmacist` role with path-traversal protection and `Cache-Control: private, no-store`.
3. **Inspect AI Draft & Verify Medicines:** Review the unverified AI extraction draft, select active medicines, quantities, and dosages, and enforce schedule restrictions (Schedule `X`, `NARCOTIC`, and `UNKNOWN` cannot be approved).
4. **Propose Generic Substitution:** Create a substitution proposal (`POST /api/v1/pharmacist/prescriptions/{id}/substitution-requests`). Approval is blocked while any request is `pending`, and declined/unapproved substitutes cannot be used.
5. **Approve or Reject Prescription:** Submit final review (`POST /api/v1/pharmacist/prescriptions/{id}/review`).
6. **Order Lifecycle Management:** Advance orders through `confirmed -> preparing -> ready -> dispatched -> delivered`, or `cancelled` (from `confirmed`, `preparing`, or `ready`). Cancellation releases reserved stock; delivery consumes physical stock and releases reservation atomically.
7. **Refill Review:** Approve or reject customer refill plans and refill requests.

### Admin Workflow
1. **Platform Overview:** View aggregate counts of users (by role and active status), stores, orders (by status), prescriptions (by status), and inventory (`GET /api/v1/admin/overview`).
2. **Store Management:** Create new pharmacy stores (`POST /api/v1/stores`), search, filter, and update store details or active status (`GET/PATCH /api/v1/admin/stores`).
3. **User Management:** Search and filter users by role/status and update user roles or active status (`GET/PATCH /api/v1/admin/users`), with self-demotion/self-deactivation protection.
4. **Inventory CSV Import:** Upload store/medicine stock via CSV (`POST /api/v1/inventory/import`) with full-batch rollback if `available_quantity` would fall below `reserved_quantity`.

---

## AI Prescription Extraction

- **Model:** Google Gemini (`gemini-2.5-flash` via `google-genai`).
- **Behavior:** On prescription upload, the backend sends the validated PDF/image bytes with a strict transcription prompt and Pydantic `PrescriptionExtraction` JSON schema.
- **Safety Guarantees:**
  - `needs_manual_review` is always forced to `true`.
  - AI output is stored as an unverified draft in `prescriptions.ai_extraction_json`.
  - If `GEMINI_API_KEY` is missing or the Gemini API fails/times out, upload still succeeds with an empty draft and `"AI extraction unavailable. Pharmacist review is required."`
  - AI extraction **never** approves a prescription or authorizes dispensing.

---

## Database Overview

PostgreSQL 16 stores persistent state across the following core tables (managed by Alembic, head revision `c2f7a91d6e40`):

- `users` — Customer, pharmacist, and admin accounts (`role` check constraint, Argon2 `password_hash`).
- `stores` — Pharmacy locations with optional coordinates (`latitude`, `longitude`).
- `medicines` — Medicine catalogue with `schedule_category` (`OTC`, `H`, `H1`, `X`, `NARCOTIC`, `UNKNOWN`).
- `inventory` — Store-level `available_quantity` and `reserved_quantity` with `reserved_quantity <= available_quantity` check constraint.
- `prescriptions` & `prescription_items` — Uploaded document metadata, AI draft JSON, review status, and pharmacist-verified items.
- `generic_substitution_requests` — Pharmacist proposals and customer consent decisions (`pending`, `approved`, `declined`) with `responded_at` timestamps.
- `orders` & `order_items` — Customer orders, assigned store, status lifecycle, and line items.
- `refill_plans` & `refill_requests` — Pharmacist-reviewed recurring refill schedules and requests.
- `audit_logs` — Immutable action trail (`actor_id`, `action`, `entity_type`, `entity_id`, `details`, `created_at`).

---

## Project Structure

```text
mediflow-pharmacy-platform/
├── backend/
│   ├── alembic/                 # Database migrations (head: c2f7a91d6e40)
│   ├── app/
│   │   ├── api/v1/              # FastAPI route modules
│   │   ├── core/                # Config, JWT security, RBAC dependencies
│   │   ├── db/                  # SQLAlchemy engine and session management
│   │   ├── models/              # ORM models and constraints
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   └── services/            # Order, inventory, refill, storage, Gemini services
│   ├── tests/                   # Pytest suite (in-memory SQLite)
│   ├── create_admin.py          # CLI script to provision demo admin
│   ├── create_pharmacist.py     # CLI script to provision demo pharmacist
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── auth/                # AuthContext
│   │   ├── components/          # AppNavigation, ProtectedRoute
│   │   ├── lib/                 # Typed API client (api.ts)
│   │   └── pages/               # Customer, Pharmacist, and Admin pages
│   ├── package.json
│   └── .env.example
├── docker-compose.yml           # PostgreSQL 16 service on port 5433
├── README.md
├── TDD.md
└── deployment.md
```

---

## Local Setup & Startup Instructions

### Prerequisites
- Python 3.14
- Node.js 20+ and npm
- Docker Desktop with Docker Compose

### 1. Start PostgreSQL (Docker Compose)

From the repository root:

```powershell
docker compose up -d db
docker compose ps
```

Wait until `mediflow-postgres` reports `healthy`. PostgreSQL is exposed on host port `5433` (database `mediflow`, user `mediflow`).

### 2. Environment Variables

**Backend (`backend/.env`):** Copy `backend/.env.example` to `backend/.env` and configure:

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
```

**Frontend (`frontend/.env`):** Copy `frontend/.env.example` to `frontend/.env` (optional; defaults to `http://localhost:8000`):

```env
VITE_API_BASE_URL=http://localhost:8000
```

### 3. Install, Migrate & Start Backend

```powershell
cd backend
py -3.14 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

- **API Root:** `http://127.0.0.1:8000/`
- **Swagger UI:** `http://127.0.0.1:8000/docs`
- **ReDoc:** `http://127.0.0.1:8000/redoc`
- **Health (Liveness):** `http://127.0.0.1:8000/api/v1/health`
- **Readiness (DB check):** `http://127.0.0.1:8000/api/v1/ready`

#### Provisioning Demo Pharmacist & Admin Accounts
Public registration creates `customer` accounts only. To provision privileged demo accounts:

```powershell
$env:DEMO_ADMIN_EMAIL = "admin.demo@mediflow.local"
$env:DEMO_ADMIN_PASSWORD = "YourStrongAdminPassword123"
python .\create_admin.py

$env:DEMO_PHARMACIST_EMAIL = "pharmacist.demo@mediflow.local"
$env:DEMO_PHARMACIST_PASSWORD = "YourStrongPharmacistPassword123"
python .\create_pharmacist.py
```

### 4. Install & Start Frontend

In a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Testing & Verification

### Backend Automated Tests
Tests run against an isolated in-memory SQLite database (with mocked Gemini API calls where applicable) and do **not** touch PostgreSQL:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -q
```

Latest verified result: **253 passed, 1 warning**.

### Frontend Production Build

```powershell
cd frontend
npm run build
```

TypeScript compilation (`tsc -b`) and Vite production bundling (`vite build`) output to `frontend/dist/`.

---

## Known Limitations & Prototype Disclaimer

- **Not for Clinical or Production Use:** This prototype has not undergone regulatory, HIPAA/privacy, or clinical validation. Use synthetic data only.
- **No Payment Gateway:** Orders are recorded with `total_amount` of `0.00`; live payment processing (UPI, cards, COD) and medicine pricing catalogues are out of scope.
- **Draft AI Extraction:** Gemini extraction can be incomplete or unavailable and always requires manual pharmacist verification.
- **Manual Refill Requests:** Refill plans require explicit customer request submission and pharmacist/admin approval; automated background scheduling and SMS/WhatsApp notifications are not implemented.
- **Authentication Scope:** OTP login and family/caregiver profiles are not implemented.
