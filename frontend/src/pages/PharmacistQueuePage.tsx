
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ClipboardList,
  FileText,
  RefreshCw,
  UserRound,
} from "lucide-react";

import {
  ApiError,
  pharmacistApi,
  type PharmacistQueueItem,
} from "../lib/api";
import AppNavigation from "../components/AppNavigation";

export default function PharmacistQueuePage() {
  const [prescriptions, setPrescriptions] = useState<
    PharmacistQueueItem[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const data = await pharmacistApi.getQueue();
      setPrescriptions(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load the prescription queue.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <ClipboardList size={14} />
              Pharmacist workspace
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-slate-900">
              Prescription review queue
            </h1>

            <p className="mt-2 text-slate-600">
              Review customer prescriptions and verify medicine details before approval.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadQueue()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh queue
          </button>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-slate-500">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <ClipboardList size={22} />
                </span>
                <span className="text-sm font-medium">
                  Awaiting pharmacist review
                </span>
              </div>
            </div>

            <p className="mt-5 text-4xl font-bold tracking-tight text-slate-900">
              {prescriptions.length}
            </p>

            <p className="mt-2 text-sm text-slate-500">
              Pending prescriptions
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3 text-slate-500">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700">
                <FileText size={22} />
              </span>
              <span className="text-sm font-medium">
                Queue status
              </span>
            </div>

            <p className="mt-5 text-xl font-bold text-emerald-700">
              {loading ? "Loading..." : error ? "Needs attention" : "Up to date"}
            </p>

            <p className="mt-2 text-sm text-slate-500">
              {loading
                ? "Fetching pending prescriptions"
                : error
                  ? "Queue could not be refreshed"
                  : "Queue data successfully loaded"}
            </p>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={20} className="shrink-0" />
            <div>
              <p className="font-semibold">
                Could not load prescriptions
              </p>
              <p className="mt-1">{error}</p>
            </div>
          </div>
        )}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-5 sm:px-6">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Pending prescriptions
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Uploaded documents awaiting pharmacist verification.
              </p>
            </div>

            <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
              {prescriptions.length} pending
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center">
              <RefreshCw
                size={28}
                className="mx-auto animate-spin text-emerald-700"
              />
              <p className="mt-4 font-medium text-slate-700">
                Loading prescription queue...
              </p>
            </div>
          ) : prescriptions.length === 0 ? (
            <div className="p-12 text-center">
              <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-slate-100">
                <ClipboardList
                  size={32}
                  className="text-slate-400"
                />
              </span>

              <p className="mt-4 font-semibold text-slate-800">
                No prescriptions awaiting review
              </p>

              <p className="mt-2 text-sm text-slate-500">
                New customer uploads will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {prescriptions.map((prescription) => (
                <article
                  key={prescription.id}
                  className="flex flex-col justify-between gap-5 p-5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:px-6"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                        <FileText size={19} />
                      </span>

                      <div className="min-w-0">
                        <h3 className="break-words font-semibold text-slate-900">
                          {prescription.original_filename}
                        </h3>

                        <p className="mt-1 text-sm text-slate-500">
                          Prescription #{prescription.id}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-2">
                        <UserRound
                          size={15}
                          className="text-slate-400"
                        />
                        {prescription.customer_name ??
                          prescription.customer_email ??
                          `Customer #${prescription.customer_id ?? "Unknown"}`}
                      </span>

                      <span className="text-slate-500">
                        Uploaded{" "}
                        {new Date(
                          prescription.created_at,
                        ).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold capitalize text-amber-700">
                      {prescription.status.replace(/_/g, " ")}
                    </span>

                    <a
                      href={`/pharmacist/prescriptions/${prescription.id}`}
                      className="inline-flex items-center justify-center rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                    >
                      Review prescription
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <FileText size={20} className="shrink-0 text-blue-700" />

          <p className="text-sm leading-6 text-blue-900">
            AI prescription extraction is a draft only. A qualified pharmacist
            must independently verify the prescription, patient details and
            medicine information before approval.
          </p>
        </div>
      </div>
    </main>
  );
}
