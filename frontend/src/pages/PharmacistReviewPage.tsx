
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  FileText,
  LoaderCircle,
  XCircle,
  Eye,
  RefreshCw,
} from "lucide-react";

import {
  ApiError,
  pharmacistApi,
  type GenericSubstitutionRequest,
  type PharmacistMedicine,
  type PharmacistPrescriptionDetail,
} from "../lib/api";
import AppNavigation from "../components/AppNavigation";

interface ReviewMedicine {
  medicine_id: number;
  quantity: number;
  dosage: string;
  substitution_request_id?: number;
}

function getErrorMessage(
  err: unknown,
  fallback: string,
): string {
  return err instanceof ApiError
    ? err.message
    : err instanceof Error
      ? err.message
      : fallback;
}

function isProhibitedMedicine(medicine: PharmacistMedicine): boolean {
  return (
    medicine.schedule_category === "X" ||
    medicine.schedule_category === "NARCOTIC" ||
    medicine.schedule_category === "UNKNOWN"
  );
}

export default function PharmacistReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const prescriptionId = Number(id);

  const [prescription, setPrescription] =
    useState<PharmacistPrescriptionDetail | null>(null);
  const [medicines, setMedicines] = useState<PharmacistMedicine[]>([]);
  const [substitutionRequests, setSubstitutionRequests] = useState<
    GenericSubstitutionRequest[]
  >([]);
  const [selected, setSelected] = useState<ReviewMedicine[]>([]);

  const [originalMedicineId, setOriginalMedicineId] = useState("");
  const [proposedMedicineId, setProposedMedicineId] = useState("");

  const [rejectionReason, setRejectionReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [proposalSubmitting, setProposalSubmitting] = useState(false);

  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [fileVisible, setFileVisible] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      if (!Number.isInteger(prescriptionId) || prescriptionId <= 0) {
        throw new Error("Invalid prescription ID.");
      }

      const [detail, catalogue, requests] = await Promise.all([
        pharmacistApi.getPrescription(prescriptionId),
        pharmacistApi.getMedicines(),
        pharmacistApi.getSubstitutionRequests(prescriptionId),
      ]);

      setPrescription(detail);
      setMedicines(catalogue);
      setSubstitutionRequests(requests);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to load prescription details."),
      );
    } finally {
      setLoading(false);
    }
  }, [prescriptionId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Release locally generated file URLs when the preview changes or unmounts.
  useEffect(() => {
    return () => {
      if (fileUrl) {
        URL.revokeObjectURL(fileUrl);
      }
    };
  }, [fileUrl]);

  const loadPrescriptionFile = async () => {
    if (!prescription) return;

    setFileLoading(true);
    setFileError("");
    setError("");

    try {
      const blob = await pharmacistApi.getPrescriptionFile(
        prescription.id,
      );

      const url = URL.createObjectURL(blob);
      setFileUrl(url);
      setFileVisible(true);
    } catch (err) {
      setFileError(
        getErrorMessage(err, "Unable to retrieve the original prescription."),
      );
    } finally {
      setFileLoading(false);
    }
  };

  const refreshSubstitutionRequests = async () => {
    if (!prescription) return;

    const requests = await pharmacistApi.getSubstitutionRequests(
      prescription.id,
    );

    setSubstitutionRequests(requests);
  };

  const addMedicine = () => {
    setSelected((current) => [
      ...current,
      {
        medicine_id: 0,
        quantity: 1,
        dosage: "",
      },
    ]);
  };

  const updateMedicine = (
    index: number,
    changes: Partial<ReviewMedicine>,
  ) => {
    setSelected((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...changes } : item,
      ),
    );
  };

  const removeMedicine = (index: number) => {
    setSelected((current) =>
      current.filter((_, itemIndex) => itemIndex !== index),
    );
  };

  const handleCreateSubstitution = async () => {
    setError("");
    setSuccess("");

    if (!prescription) return;

    const originalId = Number(originalMedicineId);
    const proposedId = Number(proposedMedicineId);

    if (!originalId || !proposedId) {
      setError("Select both the original and proposed medicines.");
      return;
    }

    if (originalId === proposedId) {
      setError("The proposed medicine must differ from the original.");
      return;
    }

    const original = medicines.find((item) => item.id === originalId);
    const proposed = medicines.find((item) => item.id === proposedId);

    if (!original || !proposed) {
      setError("Select valid medicines from the active medicine catalogue.");
      return;
    }

    if (isProhibitedMedicine(original) || isProhibitedMedicine(proposed)) {
      setError(
        "Schedule X, narcotic, and UNKNOWN medicines cannot be used in a substitution proposal.",
      );
      return;
    }

    setProposalSubmitting(true);

    try {
      await pharmacistApi.createSubstitutionRequest(prescription.id, {
        original_medicine_id: originalId,
        proposed_medicine_id: proposedId,
      });

      await refreshSubstitutionRequests();

      setOriginalMedicineId("");
      setProposedMedicineId("");
      setSuccess(
        "Substitution proposal sent to the customer for a decision.",
      );
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to create the substitution proposal."),
      );
    } finally {
      setProposalSubmitting(false);
    }
  };

  const handleApprove = async () => {
    setError("");
    setSuccess("");

    if (!prescription) return;

    if (selected.length === 0) {
      setError("Add at least one verified medicine before approval.");
      return;
    }

    if (substitutionRequests.some((item) => item.status === "pending")) {
      setError(
        "A substitution request is still awaiting the customer's decision. Resolve all pending requests before approval.",
      );
      return;
    }

    if (
      selected.some(
        (item) =>
          item.medicine_id <= 0 ||
          item.quantity <= 0 ||
          !Number.isInteger(item.quantity),
      )
    ) {
      setError(
        "Select a medicine and enter a valid positive quantity for every item.",
      );
      return;
    }

    const invalidSelection = selected.some((item) => {
      const medicine = medicines.find(
        (entry) => entry.id === item.medicine_id,
      );

      if (!medicine || isProhibitedMedicine(medicine)) {
        return true;
      }

      if (item.substitution_request_id) {
        const request = substitutionRequests.find(
          (entry) => entry.id === item.substitution_request_id,
        );

        return (
          !request ||
          request.status !== "approved" ||
          request.proposed_medicine_id !== item.medicine_id
        );
      }

      // A medicine proposed for this prescription must not be added
      // as an ordinary medicine without its approved consent request.
      return substitutionRequests.some(
        (request) => request.proposed_medicine_id === item.medicine_id,
      );
    });

    if (invalidSelection) {
      setError(
        "One or more medicine selections are invalid or do not have the required approved customer consent.",
      );
      return;
    }

    setSubmitting(true);

    try {
      await pharmacistApi.reviewPrescription(prescription.id, {
        decision: "approved",
        medicines: selected.map((item) => ({
          medicine_id: item.medicine_id,
          quantity: item.quantity,
          dosage: item.dosage.trim() || undefined,
          substitution_request_id: item.substitution_request_id,
        })),
      });

      setSuccess("Prescription approved successfully.");

      window.setTimeout(() => {
        navigate("/pharmacist/prescriptions");
      }, 1000);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to approve this prescription."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReject = async () => {
    setError("");
    setSuccess("");

    if (!prescription) return;

    const reason = rejectionReason.trim();

    if (!reason) {
      setError("Enter a rejection reason.");
      return;
    }

    if (reason.length > 500) {
      setError("Rejection reason must be 500 characters or fewer.");
      return;
    }

    setSubmitting(true);

    try {
      await pharmacistApi.reviewPrescription(prescription.id, {
        decision: "rejected",
        rejection_reason: reason,
      });

      setSuccess("Prescription rejected successfully.");

      window.setTimeout(() => {
        navigate("/pharmacist/prescriptions");
      }, 1000);
    } catch (err) {
      setError(
        getErrorMessage(err, "Unable to reject this prescription."),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-50">
        <AppNavigation />
        <div className="grid min-h-[60vh] place-items-center">
          <p className="flex items-center gap-2 text-slate-600">
            <LoaderCircle className="animate-spin" size={18} />
            Loading prescription...
          </p>
        </div>
      </main>
    );
  }

  if (!prescription) {
    return (
      <main className="min-h-screen bg-slate-50">
        <AppNavigation />
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
            <p className="font-semibold text-rose-700">
              Could not load prescription
            </p>
            <p className="mt-2 text-sm text-slate-600">{error}</p>
            <Link
              to="/pharmacist/prescriptions"
              className="mt-4 inline-block text-sm font-semibold text-emerald-700 hover:underline"
            >
              Back to queue
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const alreadyReviewed = prescription.status !== "uploaded";
  const pendingRequests = substitutionRequests.filter(
    (item) => item.status === "pending",
  );
  const approvedRequests = substitutionRequests.filter(
    (item) => item.status === "approved",
  );

  // A proposed medicine cannot be added as an ordinary medicine.
  // It must be selected through its exact approved request.
  const proposedMedicineIds = new Set(
    substitutionRequests.map((item) => item.proposed_medicine_id),
  );

  const ordinaryMedicines = medicines.filter(
    (medicine) =>
      !isProhibitedMedicine(medicine) &&
      !proposedMedicineIds.has(medicine.id),
  );

  return (
    <main className="min-h-screen bg-slate-50">
      <AppNavigation />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <header>
          <Link
            to="/pharmacist/prescriptions"
            className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 hover:underline"
          >
            <ArrowLeft size={16} />
            Back to prescription queue
          </Link>

          <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <FileText size={14} />
            Pharmacist workspace
          </div>

          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            Review prescription #{prescription.id}
          </h1>

          <p className="mt-2 text-slate-600">
            Verify the prescription and medicine details before making a decision.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
          >
            <AlertCircle size={18} className="shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <CheckCircle size={18} className="shrink-0" />
            <p>{success}</p>
          </div>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <UserRoundIcon />
            <h2 className="font-semibold text-slate-900">
              Customer and upload details
            </h2>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Customer
              </p>
              <p className="mt-1 font-medium text-slate-800">
                {prescription.customer_name}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Email
              </p>
              <p className="mt-1 break-words font-medium text-slate-800">
                {prescription.customer_email}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Original filename
              </p>
              <p className="mt-1 flex items-start gap-2 font-medium text-slate-800">
                <FileText size={16} className="mt-1 shrink-0" />
                <span className="break-words">
                  {prescription.original_filename}
                </span>
              </p>
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Uploaded
              </p>
              <p className="mt-1 font-medium text-slate-800">
                {new Date(prescription.created_at).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              File type
            </p>
            <p className="mt-1 text-sm text-slate-700">
              {prescription.mime_type}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => void loadPrescriptionFile()}
              disabled={fileLoading}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {fileLoading ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : (
                <Eye size={17} />
              )}
              {fileLoading ? "Loading original..." : "View original prescription"}
            </button>

            {fileError && (
              <p role="alert" className="mt-3 text-sm text-rose-600">
                {fileError}
              </p>
            )}

            {fileVisible && fileUrl && (
              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
                  <p className="text-sm font-semibold text-slate-800">
                    Original uploaded file
                  </p>
                  <button
                    type="button"
                    onClick={() => setFileVisible(false)}
                    className="text-sm font-medium text-slate-500 hover:text-slate-800"
                  >
                    Hide preview
                  </button>
                </div>

                {prescription.mime_type.startsWith("image/") ? (
                  <div className="p-3">
                    <img
                      src={fileUrl}
                      alt="Original uploaded prescription"
                      className="mx-auto max-h-[700px] max-w-full rounded-lg object-contain"
                    />
                  </div>
                ) : (
                  <iframe
                    src={fileUrl}
                    title="Original uploaded prescription PDF"
                    className="h-[650px] w-full bg-white"
                  />
                )}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
              <AlertCircle size={20} />
            </span>

            <div>
              <h2 className="font-semibold text-amber-900">
                AI extraction draft — not verified
              </h2>
              <p className="mt-2 text-sm leading-6 text-amber-800">
                Treat extracted information as a draft only. Independently verify all details against the original prescription.
              </p>
            </div>
          </div>

          <pre className="mt-5 max-h-72 overflow-auto rounded-xl border border-amber-100 bg-white p-4 text-xs leading-5 text-slate-700">
            {JSON.stringify(
              prescription.ai_extraction_json ?? {
                message: "No AI extraction data is available.",
              },
              null,
              2,
            )}
          </pre>
        </section>

        {prescription.items.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-900">
              Previously recorded prescription items
            </h2>

            <div className="mt-5 space-y-3">
              {prescription.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                >
                  <p className="font-medium text-slate-800">
                    {item.extracted_name}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Dosage: {item.dosage ?? "Not specified"} · Quantity:{" "}
                    {item.quantity ?? "Not specified"}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {alreadyReviewed ? (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <CheckCircle size={20} className="text-emerald-700" />
              <h2 className="font-semibold text-slate-900">
                Review completed
              </h2>
            </div>

            <p className="mt-3 text-sm text-slate-600">
              Current status:{" "}
              <span className="font-semibold capitalize">
                {prescription.status.replace(/_/g, " ")}
              </span>
            </p>

            {prescription.rejection_reason && (
              <div className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
                <p className="font-semibold">Rejection reason</p>
                <p className="mt-1">{prescription.rejection_reason}</p>
              </div>
            )}
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Customer substitution consent
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Propose an alternative only after verifying the original prescription. The customer must make the decision.
                </p>
              </div>

              <div className="mt-5 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                  Original prescribed medicine
                  <select
                    value={originalMedicineId}
                    onChange={(event) =>
                      setOriginalMedicineId(event.target.value)
                    }
                    disabled={proposalSubmitting}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="">Select original medicine</option>
                    {medicines
                      .filter((medicine) => !isProhibitedMedicine(medicine))
                      .map((medicine) => (
                        <option key={medicine.id} value={medicine.id}>
                          {medicine.name}
                          {medicine.strength ? ` — ${medicine.strength}` : ""}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="text-sm font-medium text-slate-700">
                  Proposed alternative
                  <select
                    value={proposedMedicineId}
                    onChange={(event) =>
                      setProposedMedicineId(event.target.value)
                    }
                    disabled={proposalSubmitting}
                    className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="">Select proposed medicine</option>
                    {medicines
                      .filter((medicine) => !isProhibitedMedicine(medicine))
                      .map((medicine) => (
                        <option key={medicine.id} value={medicine.id}>
                          {medicine.name}
                          {medicine.strength ? ` — ${medicine.strength}` : ""}
                        </option>
                      ))}
                  </select>
                </label>

                <div className="sm:col-span-2">
                  <button
                    type="button"
                    onClick={() => void handleCreateSubstitution()}
                    disabled={proposalSubmitting || submitting}
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-white px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {proposalSubmitting ? (
                      <LoaderCircle size={17} className="animate-spin" />
                    ) : (
                      <RefreshCw size={17} />
                    )}
                    Send substitution proposal to customer
                  </button>
                </div>
              </div>

              <div className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-semibold text-slate-900">
                    Substitution request history
                  </h3>
                  <button
                    type="button"
                    onClick={() => void refreshSubstitutionRequests().catch((err) =>
                      setError(getErrorMessage(err, "Unable to refresh requests.")),
                    )}
                    className="text-sm font-medium text-emerald-700 hover:underline"
                  >
                    Refresh status
                  </button>
                </div>

                {substitutionRequests.length === 0 ? (
                  <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-500">
                    No substitution requests have been created for this prescription.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {substitutionRequests.map((request) => (
                      <div
                        key={request.id}
                        className="rounded-xl border border-slate-200 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="font-medium text-slate-800">
                            {request.original_medicine_name}
                            <span className="mx-2 text-slate-400">→</span>
                            {request.proposed_medicine_name}
                          </p>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                              request.status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : request.status === "declined"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {request.status}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-slate-500">
                          Request #{request.id} · Created{" "}
                          {new Date(request.created_at).toLocaleString()}
                        </p>

                        {request.responded_at && (
                          <p className="mt-1 text-xs text-slate-500">
                            Customer responded{" "}
                            {new Date(request.responded_at).toLocaleString()}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {pendingRequests.length > 0 && (
                <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <p className="font-semibold">
                    Customer decision required
                  </p>
                  <p className="mt-1">
                    {pendingRequests.length} substitution request
                    {pendingRequests.length === 1 ? " is" : "s are"} still pending.
                    Prescription approval is blocked until all requests are resolved.
                  </p>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Verified medicines
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Select verified medicines. Use an approved substitution request when selecting an alternative.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addMedicine}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
                >
                  Add medicine
                </button>
              </div>

              {selected.length === 0 && (
                <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                  <FileText size={28} className="mx-auto text-slate-400" />
                  <p className="mt-3 font-medium text-slate-700">
                    No medicines added yet
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Add verified medicine details before approving.
                  </p>
                </div>
              )}

              <div className="mt-5 space-y-5">
                {selected.map((item, index) => {
                  const chosenRequest = substitutionRequests.find(
                    (request) =>
                      request.id === item.substitution_request_id,
                  );

                  return (
                    <div
                      key={index}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="font-semibold text-slate-800">
                          Medicine {index + 1}
                        </h3>

                        <button
                          type="button"
                          onClick={() => removeMedicine(index)}
                          className="rounded-lg px-3 py-1.5 text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <label className="text-sm font-medium text-slate-700">
                          Approved customer substitution (optional)
                          <select
                            value={item.substitution_request_id ?? ""}
                            onChange={(event) => {
                              const requestId = Number(event.target.value);
                              const request = approvedRequests.find(
                                (entry) => entry.id === requestId,
                              );

                              updateMedicine(index, {
                                medicine_id: request
                                  ? request.proposed_medicine_id
                                  : 0,
                                substitution_request_id: request?.id,
                              });
                            }}
                            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                          >
                            <option value="">No substitution</option>
                            {approvedRequests.map((request) => (
                              <option
                                key={request.id}
                                value={request.id}
                              >
                                {request.original_medicine_name} →{" "}
                                {request.proposed_medicine_name} (Request #
                                {request.id})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="text-sm font-medium text-slate-700">
                          {chosenRequest
                            ? "Customer-approved alternative"
                            : "Active medicine"}
                          <select
                            value={item.medicine_id || ""}
                            disabled={Boolean(chosenRequest)}
                            onChange={(event) =>
                              updateMedicine(index, {
                                medicine_id: Number(event.target.value),
                                substitution_request_id: undefined,
                              })
                            }
                            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 disabled:bg-slate-100 disabled:text-slate-500"
                          >
                            <option value="">Select medicine</option>
                            {(chosenRequest
                              ? medicines.filter(
                                  (medicine) =>
                                    medicine.id === item.medicine_id,
                                )
                              : ordinaryMedicines
                            ).map((medicine) => (
                              <option
                                key={medicine.id}
                                value={medicine.id}
                              >
                                {medicine.name}
                                {medicine.strength
                                  ? ` — ${medicine.strength}`
                                  : ""}
                                {` (${medicine.schedule_category})`}
                              </option>
                            ))}
                          </select>
                          {chosenRequest && (
                            <span className="mt-1 block text-xs text-emerald-700">
                              Linked to approved customer request #
                              {chosenRequest.id}
                            </span>
                          )}
                        </label>

                        <label className="text-sm font-medium text-slate-700">
                          Quantity
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={item.quantity}
                            onChange={(event) =>
                              updateMedicine(index, {
                                quantity: Number(event.target.value),
                              })
                            }
                            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                          />
                        </label>

                        <label className="text-sm font-medium text-slate-700">
                          Dosage instructions
                          <input
                            type="text"
                            maxLength={150}
                            value={item.dosage}
                            onChange={(event) =>
                              updateMedicine(index, {
                                dosage: event.target.value,
                              })
                            }
                            placeholder="Enter verified dosage instructions"
                            className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50 p-4">
                <p className="text-xs leading-5 text-amber-900">
                  Medicines classified as Schedule X, narcotic, or UNKNOWN cannot be approved through this workflow. Verify applicable prescription requirements before approval. AI extraction is not a substitute for checking the original prescription.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 text-rose-700">
                  <XCircle size={20} />
                </span>
                <div>
                  <h2 className="font-semibold text-slate-900">
                    Reject prescription
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    A rejection reason is required.
                  </p>
                </div>
              </div>

              <label className="mt-5 block text-sm font-medium text-slate-700">
                Rejection reason
                <textarea
                  value={rejectionReason}
                  onChange={(event) =>
                    setRejectionReason(event.target.value)
                  }
                  maxLength={500}
                  rows={4}
                  placeholder="Explain why this prescription cannot be accepted."
                  className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 outline-none transition focus:border-rose-400 focus:ring-2 focus:ring-rose-100"
                />
              </label>

              <p className="mt-2 text-right text-xs text-slate-400">
                {rejectionReason.length}/500
              </p>
            </section>

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => void handleReject()}
                disabled={submitting || proposalSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-white px-5 py-3 font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <XCircle size={18} />
                Reject prescription
              </button>

              <button
                type="button"
                onClick={() => void handleApprove()}
                disabled={
                  submitting ||
                  proposalSubmitting ||
                  pendingRequests.length > 0
                }
                title={
                  pendingRequests.length > 0
                    ? "Resolve pending customer substitution requests first."
                    : undefined
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 font-semibold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <LoaderCircle className="animate-spin" size={18} />
                ) : (
                  <CheckCircle size={18} />
                )}
                Approve prescription
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function UserRoundIcon() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600">
      <FileText size={20} />
    </span>
  );
}
