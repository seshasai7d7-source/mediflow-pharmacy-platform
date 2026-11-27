
import { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  RefreshCw,
  Package,
  Clock,
  CheckCircle2,
  Truck,
  AlertCircle,
  ArrowRight,
  ShoppingBag,
} from "lucide-react";

import AppNavigation from "../components/AppNavigation";
import {
  ApiError,
  orderApi,
  type OrderResponse,
  type OrderStatus,
  type OrderStatusUpdate,
} from "../lib/api";

const allowedTransitions: Record<OrderStatus, OrderStatusUpdate[]> = {
  pending_review: [],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["dispatched", "cancelled"],
  dispatched: ["delivered"],
  delivered: [],
  cancelled: [],
};

const statusStyles: Record<OrderStatus, string> = {
  pending_review: "bg-amber-100 text-amber-800 border-amber-200",
  confirmed: "bg-blue-100 text-blue-800 border-blue-200",
  preparing: "bg-indigo-100 text-indigo-800 border-indigo-200",
  ready: "bg-violet-100 text-violet-800 border-violet-200",
  dispatched: "bg-cyan-100 text-cyan-800 border-cyan-200",
  delivered: "bg-emerald-100 text-emerald-800 border-emerald-200",
  cancelled: "bg-rose-100 text-rose-800 border-rose-200",
};

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(value);
}

function formatStatus(status: string): string {
  return status.replace(/_/g, " ");
}

function getStatusIcon(status: OrderStatus) {
  switch (status) {
    case "confirmed":
      return <CheckCircle2 size={15} />;
    case "preparing":
      return <Package size={15} />;
    case "ready":
      return <CheckCircle2 size={15} />;
    case "dispatched":
      return <Truck size={15} />;
    case "delivered":
      return <CheckCircle2 size={15} />;
    case "cancelled":
      return <AlertCircle size={15} />;
    default:
      return <Clock size={15} />;
  }
}

export default function OrderManagementPage() {
  const [orders, setOrders] = useState<OrderResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await orderApi.getAllOrders();
      setOrders(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to load pharmacy orders.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function handleStatusUpdate(
    orderId: number,
    newStatus: OrderStatusUpdate,
  ) {
    const confirmed = window.confirm(
      `Change order status to "${formatStatus(newStatus)}"?`,
    );

    if (!confirmed) return;

    setBusyOrderId(orderId);
    setError("");
    setSuccess("");

    try {
      const updatedOrder = await orderApi.updateOrderStatus(
        orderId,
        newStatus,
      );

      setOrders((currentOrders) =>
        currentOrders.map((order) =>
          order.id === orderId ? updatedOrder : order,
        ),
      );

      setSuccess(
        `Order ${updatedOrder.order_number} updated to ${formatStatus(updatedOrder.status)}.`,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to update the order status.",
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  const totalOrders = orders.length;
  const preparingOrders = orders.filter(
    (order) => order.status === "preparing",
  ).length;
  const readyOrders = orders.filter(
    (order) => order.status === "ready",
  ).length;
  const dispatchedOrders = orders.filter(
    (order) => order.status === "dispatched",
  ).length;

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8">
        {/* Page heading */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
              <ClipboardList size={16} />
              Pharmacist workspace
            </div>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Order Management
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
              Monitor customer orders, review order items, and
              manage fulfilment through the order lifecycle.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Refresh orders
          </button>
        </div>

        {/* Summary cards */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Total orders
              </p>
              <div className="rounded-xl bg-slate-100 p-2.5 text-slate-700">
                <ShoppingBag size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {loading ? "—" : totalOrders}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              All orders accessible to the pharmacist
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Preparing
              </p>
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
                <Package size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {loading ? "—" : preparingOrders}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Orders being prepared
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Ready
              </p>
              <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
                <CheckCircle2 size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {loading ? "—" : readyOrders}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Orders ready for dispatch
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">
                Dispatched
              </p>
              <div className="rounded-xl bg-cyan-50 p-2.5 text-cyan-700">
                <Truck size={20} />
              </div>
            </div>
            <p className="mt-4 text-3xl font-bold text-slate-900">
              {loading ? "—" : dispatchedOrders}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Orders in transit
            </p>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <div>{error}</div>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            <div>{success}</div>
          </div>
        )}

        {/* Orders */}
        <section className="mt-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Pharmacy orders
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Order details and available fulfilment actions.
              </p>
            </div>

            {!loading && (
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                {totalOrders} record{totalOrders === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <RefreshCw
                className="mx-auto animate-spin text-emerald-700"
                size={28}
              />
              <p className="mt-4 text-sm font-medium text-slate-700">
                Loading pharmacy orders...
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Retrieving order information
              </p>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-slate-100 text-slate-400">
                <Package size={30} />
              </div>

              <h3 className="mt-5 text-lg font-semibold text-slate-900">
                No orders found
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Customer orders will appear here when they are
                created. Approved prescriptions can generate
                orders through the pharmacy workflow.
              </p>

              <button
                type="button"
                onClick={() => void loadOrders()}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <RefreshCw size={16} />
                Refresh
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {orders.map((order) => {
                const nextStatuses =
                  allowedTransitions[order.status] ?? [];

                return (
                  <article
                    key={order.id}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
                  >
                    {/* Order header */}
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 p-5 sm:p-6">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Order number
                        </p>

                        <h3 className="mt-1 text-xl font-bold text-slate-900">
                          {order.order_number}
                        </h3>

                        <p className="mt-1 text-xs text-slate-500">
                          Internal order ID: {order.id}
                        </p>
                      </div>

                      <div
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold capitalize ${
                          statusStyles[order.status]
                        }`}
                      >
                        {getStatusIcon(order.status)}
                        {formatStatus(order.status)}
                      </div>
                    </div>

                    {/* Order metadata */}
                    <div className="grid gap-4 border-b border-slate-100 bg-slate-50/70 p-5 sm:grid-cols-2 lg:grid-cols-4 sm:p-6">
                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Customer ID
                        </p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {order.customer_id}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Store ID
                        </p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {order.store_id ?? "Not assigned"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Prescription ID
                        </p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {order.prescription_id ?? "N/A"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500">
                          Created
                        </p>
                        <p className="mt-1 font-semibold text-slate-800">
                          {formatDate(order.created_at)}
                        </p>
                      </div>
                    </div>

                    {/* Items */}
                    <div className="p-5 sm:p-6">
                      <div className="flex items-center gap-2">
                        <Package size={18} className="text-emerald-700" />
                        <h4 className="font-semibold text-slate-900">
                          Order items
                        </h4>
                      </div>

                      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[440px] text-left text-sm">
                          <thead className="bg-slate-50">
                            <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                              <th className="px-4 py-3">
                                Medicine ID
                              </th>
                              <th className="px-4 py-3">
                                Quantity
                              </th>
                              <th className="px-4 py-3 text-right">
                                Unit price
                              </th>
                            </tr>
                          </thead>

                          <tbody>
                            {order.items.map((item) => (
                              <tr
                                key={item.id}
                                className="border-t border-slate-100"
                              >
                                <td className="px-4 py-3 font-medium text-slate-800">
                                  {item.medicine_id}
                                </td>

                                <td className="px-4 py-3 text-slate-600">
                                  {item.quantity}
                                </td>

                                <td className="px-4 py-3 text-right text-slate-600">
                                  {formatCurrency(item.unit_price)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Total and actions */}
                      <div className="mt-5 flex flex-col justify-between gap-5 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            Order total
                          </p>

                          <p className="mt-1 text-2xl font-bold text-slate-900">
                            {formatCurrency(order.total_amount)}
                          </p>

                          {order.total_amount === 0 && (
                            <p className="mt-2 text-xs text-amber-700">
                              Demo pricing placeholder; payment
                              is not enabled.
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 sm:items-end">
                          {nextStatuses.length > 0 ? (
                            <>
                              <p className="text-xs font-medium text-slate-500">
                                Available actions
                              </p>

                              <div className="flex flex-wrap gap-2">
                                {nextStatuses.map((nextStatus) => (
                                  <button
                                    key={nextStatus}
                                    type="button"
                                    disabled={
                                      busyOrderId === order.id
                                    }
                                    onClick={() =>
                                      void handleStatusUpdate(
                                        order.id,
                                        nextStatus,
                                      )
                                    }
                                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                      nextStatus === "cancelled"
                                        ? "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                                        : "bg-emerald-700 text-white hover:bg-emerald-800"
                                    }`}
                                  >
                                    {busyOrderId === order.id
                                      ? "Updating..."
                                      : `Mark ${formatStatus(nextStatus)}`}

                                    {busyOrderId !== order.id && (
                                      <ArrowRight size={15} />
                                    )}
                                  </button>
                                ))}
                              </div>
                            </>
                          ) : (
                            <p className="rounded-xl bg-slate-50 px-4 py-3 text-xs font-medium text-slate-500">
                              No further status transitions
                              available.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Workflow note */}
        <div className="mt-8 rounded-2xl border border-emerald-100 bg-emerald-50 p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-100 p-2 text-emerald-800">
              <ClipboardList size={20} />
            </div>

            <div>
              <h3 className="font-semibold text-emerald-900">
                Order fulfilment workflow
              </h3>

              <p className="mt-2 text-sm leading-6 text-emerald-800">
                Confirmed → Preparing → Ready → Dispatched →
                Delivered. Cancellation is available only
                during the permitted stages. Status changes
                are validated by the backend.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
