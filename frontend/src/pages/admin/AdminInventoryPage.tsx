
import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
  X,
} from "lucide-react";
import {
  inventoryApi,
  type InventoryImportResponse,
} from "../../lib/api";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function AdminInventoryPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<InventoryImportResponse | null>(null);

  function selectFile(selected: File | null) {
    setError("");
    setResult(null);

    if (!selected) {
      setFile(null);
      return;
    }

    if (!selected.name.toLowerCase().endsWith(".csv")) {
      setFile(null);
      setError("Please select a CSV file.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (selected.size === 0) {
      setFile(null);
      setError("The selected file is empty.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("The CSV file must be 5 MB or smaller.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setFile(selected);
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file || uploading) return;

    setUploading(true);
    setError("");
    setResult(null);

    try {
      const response = await inventoryApi.importCsv(file);
      setResult(response);
      setFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to import inventory CSV.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-medium text-blue-600">Administration</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Inventory CSV Import
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or update store inventory records by uploading a CSV file.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {result && (
        <div
          role="status"
          className="space-y-4 rounded-xl border border-green-200 bg-green-50 p-5"
        >
          <div className="flex items-center gap-2 text-green-800">
            <CheckCircle2 size={20} />
            <h2 className="font-semibold">Import completed</h2>
          </div>

          <p className="text-sm text-green-800">{result.message}</p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-green-200 bg-white p-3">
              <p className="text-xs text-slate-500">Processed</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {result.records_processed}
              </p>
            </div>
            <div className="rounded-lg border border-green-200 bg-white p-3">
              <p className="text-xs text-slate-500">Created</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {result.records_created}
              </p>
            </div>
            <div className="rounded-lg border border-green-200 bg-white p-3">
              <p className="text-xs text-slate-500">Updated</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {result.records_updated}
              </p>
            </div>
            <div className="rounded-lg border border-green-200 bg-white p-3">
              <p className="text-xs text-slate-500">Skipped</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {result.records_skipped}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
            <FileSpreadsheet size={22} />
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">Upload inventory file</h2>
            <p className="mt-1 text-sm text-slate-500">
              Select a CSV file containing store, medicine, and quantity data.
            </p>
          </div>
        </div>

        <form onSubmit={(event) => void handleUpload(event)} className="mt-6 space-y-5">
          <label
            htmlFor="inventory-csv"
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center transition hover:border-blue-400 hover:bg-blue-50/50"
          >
            <Upload size={30} className="text-slate-400" />
            <span className="mt-3 text-sm font-semibold text-slate-800">
              Choose a CSV file
            </span>
            <span className="mt-1 text-xs text-slate-500">
              CSV format only · Maximum file size 5 MB
            </span>
            <input
              ref={fileInputRef}
              id="inventory-csv"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              disabled={uploading}
              onChange={(event) =>
                selectFile(event.target.files?.[0] ?? null)
              }
            />
          </label>

          {file && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
              <div className="flex min-w-0 items-center gap-3">
                <FileSpreadsheet
                  size={20}
                  className="shrink-0 text-green-600"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {file.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFile(null);
                  setError("");
                  if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                  }
                }}
                disabled={uploading}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                aria-label="Remove selected file"
              >
                <X size={18} />
              </button>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h3 className="text-sm font-semibold text-slate-800">
              Required CSV columns
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Your CSV must contain these exact headers:
            </p>
            <code className="mt-2 block overflow-x-auto rounded bg-white p-3 text-xs text-slate-700">
              store_id,medicine_id,available_quantity
            </code>
            <p className="mt-2 text-xs text-slate-500">
              Each row must reference a valid store and medicine ID. Quantity
              must be a valid non-negative number.
            </p>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!file || uploading}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={16} />
              {uploading ? "Importing..." : "Import inventory"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
