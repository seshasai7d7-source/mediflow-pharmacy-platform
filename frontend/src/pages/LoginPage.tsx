
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HeartPulse,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Zap,
} from "lucide-react";

import { useAuth } from "../auth/AuthContext";
import { ApiError } from "../lib/api";

export default function LoginPage() {
  const { login, devLogin, user, loading } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50">
        <p className="text-sm font-medium text-slate-500">
          Loading your workspace...
        </p>
      </main>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      await login({ email: email.trim(), password });
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDevLogin() {
    setError("");
    setSubmitting(true);

    try {
      await devLogin();
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : "Unable to start the demo session. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-2">
      {/* Brand panel */}
      <section className="relative hidden min-h-screen overflow-hidden bg-emerald-950 p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full border border-white/10" />
        <div className="absolute -bottom-40 -left-24 h-[30rem] w-[30rem] rounded-full border border-white/10" />
        <div className="absolute right-20 top-1/3 h-48 w-48 rounded-full bg-emerald-700/20 blur-3xl" />

        <Link to="/" className="relative z-10 flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-950/30">
            <HeartPulse size={27} />
          </span>
          <span className="text-2xl font-bold tracking-tight">MediFlow</span>
        </Link>

        <div className="relative z-10 max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-sm font-medium text-emerald-200">
            <ShieldCheck size={16} />
            Pharmacy management platform
          </span>

          <h1 className="mt-8 text-5xl font-semibold leading-[1.15] tracking-tight xl:text-6xl">
            Better pharmacy
            <span className="block text-emerald-300">
              experiences,
            </span>
            connected.
          </h1>

          <p className="mt-6 max-w-lg text-lg leading-8 text-emerald-100/75">
            Manage medicine orders, prescription reviews and pharmacy
            operations through one connected digital workspace.
          </p>

          <div className="mt-10 space-y-4">
            {[
              "Simple medicine ordering and refill management",
              "Pharmacist-reviewed prescription workflow",
              "Centralized inventory and store operations",
            ].map((feature) => (
              <div key={feature} className="flex items-center gap-3">
                <CheckCircle2
                  size={19}
                  className="shrink-0 text-emerald-300"
                />
                <span className="text-sm text-emerald-50/90">
                  {feature}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 border-t border-white/10 pt-6">
          <p className="text-xs leading-6 text-emerald-100/60">
            MediFlow is a software demonstration using synthetic data.
            It is not a live pharmacy service.
          </p>
        </div>
      </section>

      {/* Login panel */}
      <section className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="mb-10 flex items-center gap-3 lg:hidden"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-700 text-white">
              <HeartPulse size={24} />
            </span>
            <span className="text-2xl font-bold tracking-tight text-emerald-950">
              MediFlow
            </span>
          </Link>

          <div className="mb-8">
            <p className="text-sm font-semibold uppercase tracking-widest text-emerald-700">
              Welcome back
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Sign in to MediFlow
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              Enter your account details to access your workspace.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            {error && (
              <div
                role="alert"
                className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>

                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 transition focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-600/10">
                  <Mail
                    size={18}
                    className="ml-4 shrink-0 text-slate-400"
                  />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-transparent px-3 py-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Password
                  </label>
                </div>

                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 transition focus-within:border-emerald-600 focus-within:bg-white focus-within:ring-4 focus-within:ring-emerald-600/10">
                  <LockKeyhole
                    size={18}
                    className="ml-4 shrink-0 text-slate-400"
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-transparent px-3 py-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="mr-3 rounded-lg p-2 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-600/20 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Signing in..." : "Sign in to your account"}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>

            {import.meta.env.DEV && (
              <>
                <div className="my-6 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400">
                    OR
                  </span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>

                <button
                  type="button"
                  onClick={handleDevLogin}
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Zap size={17} />
                  Quick Login — Demo Customer
                </button>

                <p className="mt-3 text-center text-xs leading-5 text-slate-400">
                  Development use only. Uses a synthetic customer account.
                </p>
              </>
            )}

            <div className="mt-7 border-t border-slate-100 pt-6 text-center">
              <p className="text-sm text-slate-600">
                New to MediFlow?{" "}
                <Link
                  to="/register"
                  className="font-semibold text-emerald-700 hover:text-emerald-900 hover:underline"
                >
                  Create an account
                </Link>
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">
            <ShieldCheck size={14} />
            <span>
              Staff accounts are provisioned by an administrator.
            </span>
          </div>

          <p className="mt-5 text-center text-xs leading-5 text-slate-400">
            MediFlow prototype · Synthetic data only · Not for real
            prescriptions or patient information
          </p>
        </div>
      </section>
    </main>
  );
}
