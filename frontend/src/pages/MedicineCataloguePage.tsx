
import { useEffect, useState } from "react";
import {
  PackageSearch,
  Search,
  Store,
  Pill,
  ChevronLeft,
  ChevronRight,
  FileText,
} from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import AppNavigation from "../components/AppNavigation";
import {
  ApiError,
  inventoryApi,
  storeApi,
  type AdminStore,
  type MedicineCatalogueItem,
  type MedicineCatalogueResponse,
} from "../lib/api";

const PAGE_SIZE = 20;

export default function MedicineCataloguePage() {
  const { user } = useAuth();

  const [search, setSearch] = useState("");
  const [storeId, setStoreId] = useState<number | undefined>();
  const [currentPage, setCurrentPage] = useState(1);
  const [stores, setStores] = useState<AdminStore[]>([]);

  const [catalogue, setCatalogue] = useState<MedicineCatalogueResponse>({
    items: [],
    total: 0,
    skip: 0,
    limit: PAGE_SIZE,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    storeApi
      .getStores()
      .then((result) => {
        if (active) setStores(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof ApiError
              ? reason.message
              : "Unable to load stores.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");

    inventoryApi
      .getCatalogue({
        search: search.trim() || undefined,
        store_id: storeId,
        skip: (currentPage - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      })
      .then((result) => {
        if (active) setCatalogue(result);
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(
            reason instanceof ApiError
              ? reason.message
              : "Unable to load medicines.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, storeId, currentPage]);

  if (!user) return null;

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <section className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
              <Pill size={14} />
              Customer catalogue
            </div>

            <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
              Browse medicines
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Search medicines and explore availability across pharmacy stores.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm">
            <span className="font-semibold text-slate-900">
              {catalogue.total}
            </span>{" "}
            medicines found
          </div>
        </div>

        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Search size={18} className="text-emerald-700" />
            <h2 className="font-semibold text-slate-900">
              Find your medicine
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_300px]">
            <label className="text-sm font-medium text-slate-700">
              Search medicines
              <div className="relative mt-2">
                <Search
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Medicine, generic name, or brand"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 font-normal outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </label>

            <label className="text-sm font-medium text-slate-700">
              Pharmacy store
              <div className="relative mt-2">
                <Store
                  size={18}
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <select
                  value={storeId ?? ""}
                  onChange={(event) => {
                    setStoreId(
                      event.target.value
                        ? Number(event.target.value)
                        : undefined,
                    );
                    setCurrentPage(1);
                  }}
                  className="w-full appearance-none rounded-xl border border-slate-300 bg-slate-50 py-3 pl-11 pr-4 font-normal outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                >
                  <option value="">All active stores</option>
                  {stores.map((store) => (
                    <option key={store.id} value={store.id}>
                      {store.name} - {store.city}
                    </option>
                  ))}
                </select>
              </div>
            </label>
          </div>
        </section>

        {loading ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
            <p className="mt-4 text-sm text-slate-500">
              Loading medicines...
            </p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-8 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700"
          >
            {error}
          </div>
        ) : catalogue.items.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
            <PackageSearch
              className="mx-auto text-slate-400"
              size={42}
            />
            <h2 className="mt-4 font-semibold text-slate-900">
              No medicines found
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Try another search term or select a different pharmacy store.
            </p>
            {(search || storeId !== undefined) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStoreId(undefined);
                  setCurrentPage(1);
                }}
                className="mt-5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <section className="mt-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Available medicines
              </h2>
              <p className="text-xs text-slate-500">
                Availability is based on the selected store and current inventory.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {catalogue.items.map((medicine: MedicineCatalogueItem) => (
                <article
                  key={medicine.id}
                  className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-emerald-200 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Pill size={22} />
                    </div>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        medicine.is_available
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {medicine.is_available ? "Available" : "Unavailable"}
                    </span>
                  </div>

                  <div className="mt-5">
                    <h3 className="text-lg font-semibold text-slate-900">
                      {medicine.name}
                    </h3>

                    {medicine.brand_name && (
                      <p className="mt-1 text-sm text-slate-500">
                        Brand: {medicine.brand_name}
                      </p>
                    )}
                  </div>

                  <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                    {medicine.generic_name && (
                      <div className="col-span-2">
                        <dt className="text-xs font-medium text-slate-400">
                          Generic name
                        </dt>
                        <dd className="mt-1 font-medium text-slate-700">
                          {medicine.generic_name}
                        </dd>
                      </div>
                    )}

                    {medicine.strength && (
                      <div>
                        <dt className="text-xs font-medium text-slate-400">
                          Strength
                        </dt>
                        <dd className="mt-1 text-slate-700">
                          {medicine.strength}
                        </dd>
                      </div>
                    )}

                    {medicine.dosage_form && (
                      <div>
                        <dt className="text-xs font-medium text-slate-400">
                          Dosage form
                        </dt>
                        <dd className="mt-1 text-slate-700">
                          {medicine.dosage_form}
                        </dd>
                      </div>
                    )}

                    <div>
                      <dt className="text-xs font-medium text-slate-400">
                        Schedule
                      </dt>
                      <dd className="mt-1 text-slate-700">
                        {medicine.schedule_category}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <p
                      className={`text-sm font-semibold ${
                        medicine.requires_prescription
                          ? "text-amber-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {medicine.requires_prescription
                        ? "Prescription required"
                        : "No prescription indicated"}
                    </p>

                    {medicine.stores.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-semibold text-slate-500">
                          Store availability
                        </p>
                        {medicine.stores.map((store) => (
                          <div
                            key={store.store_name}
                            className="flex items-start justify-between gap-3 text-xs text-slate-600"
                          >
                            <span>{store.store_name}</span>
                            <span className="shrink-0 font-medium text-slate-700">
                              {store.available_quantity} available
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {medicine.requires_prescription && (
                    <div className="mt-auto pt-5">
                      <Link
                        to="/prescriptions"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
                      >
                        <FileText size={16} />
                        Upload prescription
                      </Link>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}

        {!loading && !error && catalogue.total > 0 && (
          <nav
            aria-label="Medicine catalogue pagination"
            className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <p className="text-sm text-slate-600" aria-live="polite">
              Showing {catalogue.skip + 1}-
              {Math.min(
                catalogue.skip + catalogue.items.length,
                catalogue.total,
              )}{" "}
              of {catalogue.total} medicines
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => page - 1)}
                disabled={catalogue.skip === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <span className="text-sm font-medium text-slate-600">
                Page {currentPage}
              </span>

              <button
                type="button"
                onClick={() => setCurrentPage((page) => page + 1)}
                disabled={
                  catalogue.skip + catalogue.limit >= catalogue.total
                }
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </nav>
        )}

        <footer className="mt-10 border-t border-slate-200 py-6 text-center text-xs text-slate-400">
          MediFlow Pharmacy Platform
        </footer>
      </section>
    </main>
  );
}
