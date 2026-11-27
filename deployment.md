# MediFlow Public Deployment Guide

This document describes the public demonstration deployment of the MediFlow Pharmacy Platform.

MediFlow is a portfolio and software development prototype. It is not intended for real pharmacy operations, clinical dispensing, or real patient information.

## 1. Deployment Architecture

The public demonstration uses the following services:

| Service | Responsibility |
|---|---|
| Vercel | React frontend hosting |
| Render | FastAPI backend hosting |
| Neon | Managed PostgreSQL database |
| Supabase | Private prescription document storage |
| Google Gemini | AI-assisted draft prescription extraction |

### Application URLs

| Component | URL |
|---|---|
| Frontend | https://mediflow-pharmacy-platform.vercel.app |
| Backend | https://mediflow-api-1c0f.onrender.com |
| Swagger API Documentation | https://mediflow-api-1c0f.onrender.com/docs |
| Health Endpoint | https://mediflow-api-1c0f.onrender.com/api/v1/health |
| Readiness Endpoint | https://mediflow-api-1c0f.onrender.com/api/v1/ready |

## 2. Frontend Deployment — Vercel

The frontend is deployed through Vercel using the GitHub repository.

Configuration:

| Setting | Value |
|---|---|
| Framework | Vite |
| Root Directory | `frontend` |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Output Directory | `dist` |

### Environment Variable

Configure the following variable in the Vercel project:

```env
VITE_API_BASE_URL=https://mediflow-api-1c0f.onrender.com
```

The frontend uses this value to communicate with the deployed FastAPI backend.

Only public frontend configuration should use the `VITE_` prefix. Never expose database credentials, JWT secrets, Gemini API keys, or Supabase service role keys through frontend environment variables.

## 3. Backend Deployment — Render

The FastAPI backend is deployed as a Python web service.

Configuration:

| Setting | Value |
|---|---|
| Service | `mediflow-api` |
| Runtime | Python |
| Root Directory | `backend` |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Region | Singapore |
| Plan | Free |

### Environment Variables

Configure these variables in the Render service settings:

| Variable | Purpose |
|---|---|
| `APP_NAME` | Application name |
| `APP_ENV` | Set to `production` |
| `ENABLE_DEV_AUTH` | Set to `false` |
| `API_V1_PREFIX` | API prefix, `/api/v1` |
| `DATABASE_URL` | Neon PostgreSQL connection URI |
| `FRONTEND_ORIGINS` | Public Vercel frontend origin |
| `JWT_SECRET_KEY` | Strong production JWT secret |
| `JWT_ALGORITHM` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Access token lifetime |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend-only Supabase service role key |
| `SUPABASE_BUCKET_NAME` | `mediflow-prescriptions` |

Do not put actual secret values in this documentation or commit them to Git.

`FRONTEND_ORIGINS` must match the deployed frontend origin. The application configuration supports comma-separated origins.

## 4. Database Deployment — Neon

The public demonstration uses a dedicated Neon PostgreSQL database.

Configuration recorded for the demonstration:

- Project: `mediflow-public-demo`
- Plan: Free
- Branch: `production`
- Database: `neondb`
- Migration management: Alembic

The public database is separate from the local PostgreSQL development database.

The approved Alembic migrations were applied to Neon, and the recorded migration head is:

```text
c2f7a91d6e40
```

A read-only verification script, `backend/verify_neon.py`, was used to check the database tables.

The public database was initially verified without application seed data. Public registrations and subsequent demonstration activity may create synthetic records.

### Database Safety

- Never use the public database URL for local destructive testing.
- Never run migrations against the original local database as part of deployment verification.
- Back up or isolate databases before performing schema or data maintenance.
- Keep database connection credentials out of source control.

## 5. Prescription Storage — Supabase

Supabase Storage is configured for private prescription document storage.

Recorded configuration:

| Setting | Value |
|---|---|
| Project | `mediflow-storage` |
| Plan | Free |
| Bucket | `mediflow-prescriptions` |
| Bucket visibility | Private |
| Maximum file size | 10 MB |
| Accepted formats | PDF, JPEG, PNG |

### Storage Security

- Public bucket access is disabled.
- The backend communicates with Supabase Storage.
- The service role key is stored only in backend environment configuration.
- Prescription files use server-generated identifiers.
- Protected prescription viewing is restricted to authorized pharmacists.
- Local storage fallback is retained for development.
- Production storage requests fail safely when required storage configuration is missing.

Never publish prescription files or upload real patient information to the demonstration.

## 6. AI Integration — Google Gemini

The backend uses Google Gemini through the Google GenAI SDK.

Configured model:

```text
gemini-2.5-flash
```

The AI integration extracts draft medicine information from uploaded prescription files.

Important safeguards:

- AI output is treated as unverified draft information.
- Manual pharmacist review is mandatory.
- AI extraction does not approve prescriptions.
- AI extraction does not authorize medicine dispensing.
- Missing API configuration or an API failure must not bypass pharmacist review.

The Gemini API key is stored only in the backend environment.

## 7. Health and Readiness Verification

The deployed backend exposes two verification endpoints.

### Health

```http
GET /api/v1/health
```

This endpoint checks whether the backend application is responding.

### Readiness

```http
GET /api/v1/ready
```

This endpoint checks database connectivity.

Expected readiness response:

```json
{
  "status": "ready",
  "database": "connected"
}
```

These endpoints can also be tested through the public Swagger documentation.

## 8. Deployment Verification Status

The following verification was recorded during the public deployment process.

| Area | Status |
|---|---|
| Neon database provisioning | Complete |
| Neon Alembic migrations | Complete |
| Supabase private bucket configuration | Complete |
| Supabase storage integration test | Complete |
| Render backend deployment | Complete |
| Backend health verification | Complete |
| Database readiness verification | Complete |
| Vercel frontend deployment | Complete |
| Frontend-to-backend connectivity | Verified |
| Public customer registration | Verified |
| Public customer login | Verified |
| Customer dashboard | Verified |
| Medicine catalogue | Verified |
| Customer prescriptions page | Verified |
| Local customer, pharmacist, and admin acceptance testing | Complete |
| Public pharmacist/admin workflows | Not independently reverified in the public smoke test |

Backend automated regression testing was previously recorded at 263 passed and 1 warning. Frontend production builds were also verified during development.

These are recorded verification results, not a claim that every check was rerun during this documentation update.

## 9. Free-Tier Hosting Considerations

The demonstration uses free-tier hosting services.

Potential limitations include:

- Render free services may sleep after periods of inactivity.
- The first request after inactivity may take longer.
- Free-tier database and storage quotas apply.
- Third-party service availability and usage limits may affect the demonstration.
- External API usage may be subject to provider quotas or billing policies.

Check provider dashboards and account usage limits regularly. Do not enable paid services without reviewing the associated costs.

## 10. Security and Responsible Use

MediFlow is a demonstration prototype.

- Use synthetic customer and prescription data only.
- Do not upload real patient information.
- Do not use the application for clinical decisions or actual dispensing.
- Keep all credentials and API keys out of Git.
- Keep Supabase service role credentials backend-only.
- Keep prescription storage private.
- Do not enable development authentication in production.
- Public registration must remain restricted to customer accounts.

## 11. Related Documentation

- [Project README](../README.md)
- [Local Deployment Guide](../deployment.md)

The existing local deployment guide is retained separately from this public deployment documentation.

---

**MediFlow Pharmacy Platform — Public Demonstration Deployment**
