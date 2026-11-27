
import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  XCircle,
  AlertCircle,
  Repeat,
  CalendarClock,
  FileCheck2,
  ClipboardList,
} from "lucide-react";

import AppNavigation from "../components/AppNavigation";
import {
  ApiError,
  refillApi,
  type RefillPlan,
  type RefillRequest,
} from "../lib/api";

type ReviewDecision = "approved" | "rejected";

function formatDate(value: string | null) {
  if (!value) return "Not scheduled";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not scheduled";

  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending_review: "bg-amber-50 text-amber-800 border-amber-200",
    active: "bg-emerald-50 text-emerald-800 border-emerald-200",
    approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
    rejected: "bg-rose-50 text-rose-800 border-rose-200",
    paused: "bg-slate-100 text-slate-700 border-slate-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${
        styles[status] ?? "bg-slate-100 text-slate-700 border-slate-200"
      }`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export default function PharmacistRefillsPage() {
  const [plans, setPlans] = useState<RefillPlan[]>([]);
  const [requests, setRequests] = useState<RefillRequest[]>([]);
  const [planNotes, setPlanNotes] = useState<Record<number, string>>({});
  const [requestNotes, setRequestNotes] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [actionKey, setActionKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [planData, requestData] = await Promise.all([
        refillApi.getPlanQueue(),
        refillApi.getRequestQueue(),
      ]);

      setPlans(planData);
      setRequests(requestData);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to load the refill review queue.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function handlePlanReview(
    planId: number,
    decision: ReviewDecision,
  ) {
    const key = `plan-${planId}`;
    setActionKey(key);
    setError("");
    setSuccess("");

    try {
      await refillApi.reviewPlan(planId, {
        decision,
        review_note: planNotes[planId]?.trim() || undefined,
      });

      setSuccess(
        `Refill plan #${planId} ${decision} successfully.`,
      );

      setPlanNotes((current) => {
        const updated = { ...current };
        delete updated[planId];
        return updated;
      });

      await loadQueue();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to review the refill plan.",
      );
    } finally {
      setActionKey(null);
    }
  }

  async function handleRequestReview(
    requestId: number,
    decision: ReviewDecision,
  ) {
    const key = `request-${requestId}`;
    setActionKey(key);
    setError("");
    setSuccess("");

    try {
      const result = await refillApi.reviewRequest(requestId, {
        decision,
        review_note: requestNotes[requestId]?.trim() || undefined,
      });

      if (decision === "approved" && result.order) {
        setSuccess(
          `Refill request #${requestId} approved. Order #${result.order.id} created.`,
        );
      } else {
        setSuccess(
          `Refill request #${requestId} ${decision} successfully.`,
        );
      }

      setRequestNotes((current) => {
        const updated = { ...current };
        delete updated[requestId];
        return updated;
      });

      await loadQueue();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Unable to review the refill request.",
      );
    } finally {
      setActionKey(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <div className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-8">
        {/* Page heading */}
        <header className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
              <Repeat size={16} />
              Pharmacist workspace
            </div>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Refill Review
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Review customer refill plans and requests before
              authorizing recurring medication fulfilment.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadQueue()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh queue
          </button>
        </header>

        {/* Summary */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">
                  Pending refill plans
                </p>
                <p className="mt-3 text-3xl font-bold text-slate-900">
                  {loading ? "—" : plans.length}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Plans awaiting pharmacist review
                </p>
              </div>

              <div className="rounded-2xl bg-amber-50 p-3 text-amber-700">
                <Clock size={24} />
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-slate-500">
                  Pending refill requests
                </p>
                <p className="mt-3 text-3xl font-bold text-slate-900">
                  {loading ? "—" : requests.length}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Requests awaiting authorization
                </p>
              </div>

              <div className="rounded-2xl bg-emerald-50 p-3 text-emerald-700">
                <Repeat size={24} />
              </div>
            </div>
          </div>
        </section>

        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div>{error}</div>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <div>{success}</div>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-slate-500 shadow-sm">
            <Loader2 className="animate-spin text-emerald-700" size={28} />
            <p className="mt-4 text-sm font-medium">
              Loading refill review queue...
            </p>
            <p className="mt-1 text-xs">
              Retrieving pending plans and requests
            </p>
          </div>
        ) : (
          <>
            {/* Refill plans */}
            <section>
              <div className="mb-5 flex items-start gap-3">
                <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
                  <CalendarClock size={22} />
                </div>

                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Refill plan approvals
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    Check the prescription and requested refill
                    interval before approving a plan.
                  </p>
                </div>
              </div>

              {plans.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={28} />
                  </div>

                  <h3 className="mt-4 font-semibold text-slate-800">
                    No pending refill plans
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    New customer refill plans will appear here
                    when submitted.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {plans.map((plan) => (
                    <article
                      key={plan.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                            Refill plan
                          </p>
                          <h3 className="mt-1 text-xl font-bold text-slate-900">
                            Plan #{plan.id}
                          </h3>
                          <p className="mt-2 text-sm text-slate-500">
                            Customer #{plan.customer_id}
                          </p>
                          <p className="mt-1 text-sm text-slate-500">
                            Prescription #{plan.prescription_id}
                          </p>
                        </div>

                        <StatusBadge status={plan.status} />
                      </div>

                      <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-5 sm:grid-cols-3 sm:p-6">
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-medium text-slate-500">
                            Refill interval
                          </p>
                          <p className="mt-2 text-lg font-semibold text-slate-900">
                            Every {plan.interval_days} days
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-medium text-slate-500">
                            Submitted
                          </p>
                          <p className="mt-2 text-sm font-semibold text-slate-900">
                            {formatDate(plan.created_at)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-medium text-slate-500">
                            Next refill
                          </p>
                          <p className="mt-2 text-sm font-semibold text-slate-900">
                            {formatDate(plan.next_refill_at)}
                          </p>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <label
                          htmlFor={`plan-note-${plan.id}`}
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          Review note
                          <span className="ml-1 font-normal text-slate-400">
                            (Optional)
                          </span>
                        </label>

                        <textarea
                          id={`plan-note-${plan.id}`}
                          rows={3}
                          maxLength={500}
                          value={planNotes[plan.id] ?? ""}
                          onChange={(event) =>
                            setPlanNotes((current) => ({
                              ...current,
                              [plan.id]: event.target.value,
                            }))
                          }
                          placeholder="Add a review note for the customer..."
                          disabled={actionKey === `plan-${plan.id}`}
                          className="w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
                        />

                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              void handlePlanReview(plan.id, "approved")
                            }
                            disabled={actionKey === `plan-${plan.id}`}
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {actionKey === `plan-${plan.id}` ? (
                              <Loader2
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <CheckCircle2 size={16} />
                            )}
                            Approve plan
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handlePlanReview(plan.id, "rejected")
                            }
                            disabled={actionKey === `plan-${plan.id}`}
                            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <XCircle size={16} />
                            Reject plan
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Refill requests */}
            <section>
              <div className="mb-5 flex items-start gap-3">
                <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
                  <FileCheck2 size={22} />
                </div>

                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Refill request approvals
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    Review each due refill request. Approving a
                    request creates a refill order.
                  </p>
                </div>
              </div>

              {requests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <CheckCircle2 size={28} />
                  </div>

                  <h3 className="mt-4 font-semibold text-slate-800">
                    No pending refill requests
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Customer refill requests will appear here
                    when submitted.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {requests.map((request) => (
                    <article
                      key={request.id}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                            Refill request
                          </p>
                          <h3 className="mt-1 text-xl font-bold text-slate-900">
                            Request #{request.id}
                          </h3>
                          <p className="mt-2 text-sm text-slate-500">
                            Refill Plan #{request.plan_id}
                          </p>
                        </div>

                        <StatusBadge status={request.status} />
                      </div>

                      <div className="grid gap-3 border-b border-slate-100 bg-slate-50/70 p-5 sm:grid-cols-2 sm:p-6">
                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-medium text-slate-500">
                            Submitted
                          </p>
                          <p className="mt-2 text-sm font-semibold text-slate-900">
                            {formatDate(request.created_at)}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4">
                          <p className="text-xs font-medium text-slate-500">
                            Related order
                          </p>
                          <p className="mt-2 text-sm font-semibold text-slate-900">
                            {request.order_id
                              ? `Order #${request.order_id}`
                              : "Not created yet"}
                          </p>
                        </div>
                      </div>

                      <div className="p-5 sm:p-6">
                        <label
                          htmlFor={`request-note-${request.id}`}
                          className="mb-2 block text-sm font-semibold text-slate-700"
                        >
                          Review note
                          <span className="ml-1 font-normal text-slate-400">
                            (Optional)
                          </span>
                        </label>

                        <textarea
                          id={`request-note-${request.id}`}
                          rows={3}
                          maxLength={500}
                          value={requestNotes[request.id] ?? ""}
                          onChange={(event) =>
                            setRequestNotes((current) => ({
                              ...current,
                              [request.id]: event.target.value,
                            }))
                          }
                          placeholder="Add a review note for the customer..."
                          disabled={
                            actionKey === `request-${request.id}`
                          }
                          className="w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-50"
                        />

                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              void handleRequestReview(
                                request.id,
                                "approved",
                              )
                            }
                            disabled={
                              actionKey === `request-${request.id}`
                            }
                            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {actionKey === `request-${request.id}` ? (
                              <Loader2
                                size={16}
                                className="animate-spin"
                              />
                            ) : (
                              <CheckCircle2 size={16} />
                            )}
                            Approve and create order
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleRequestReview(
                                request.id,
                                "rejected",
                              )
                            }
                            disabled={
                              actionKey === `request-${request.id}`
                            }
                            className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <XCircle size={16} />
                            Reject request
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Safety reminder */}
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-100 p-2 text-emerald-800">
              <ClipboardList size={20} />
            </div>

            <div>
              <h3 className="font-semibold text-emerald-900">
                Pharmacist authorization
              </h3>

              <p className="mt-2 text-sm leading-6 text-emerald-800">
                Review refill requests against the approved
                prescription and applicable pharmacy rules.
                Approval is a pharmacist action; the system
                does not independently authorize medication
                refills.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
