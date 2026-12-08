// "Confirm booking" on the guest page: asks the guest once more, then tells the backend
// (`itinerary/confirm-booking/<client>/<version>/`). The backend marks the quote Accepted,
// emails the company (copy to the quote's staff member) and sends the guest a copy.
import { useState } from "react";
import { CheckCircle2, Loader2, X, AlertTriangle } from "lucide-react";
import api from "../../../Apis/api";
import { C, money } from "../Cinematic/cinematic";

export default function ConfirmBookingDialog({ clientInfo, total, clientId, versionId, isStaff, onClose, onConfirmed }) {
  const [step, setStep] = useState("ask"); // ask | sending | done | already | error
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const company = clientInfo?.company_name || "Our team";

  const confirm = async () => {
    setStep("sending");
    try {
      const r = await api.post(`itinerary/confirm-booking/${clientId}/${versionId}/`, {}, { _skipInterceptor: true });
      setResult(r.data);
      setStep(r.data.status === "already_confirmed" ? "already" : "done");
      onConfirmed?.();
    } catch (e) {
      setError(e.response?.data?.detail || "Something went wrong. Please try again in a moment.");
      setStep("error");
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-booking-title">
      <div className="relative w-full max-w-md rounded-sm p-6 shadow-2xl sm:p-8" style={{ background: C.panel, color: C.cream }}>
        {step !== "sending" && (
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 p-1.5 opacity-60 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        )}

        {(step === "ask" || step === "sending") && (
          <>
            <h2 id="confirm-booking-title" className="text-xl font-bold" style={{ color: C.strong }}>Confirm your booking?</h2>
            <p className="mt-3 text-[15px] font-semibold" style={{ color: C.strong }}>{clientInfo?.tour_title}</p>
            {Number(total) > 0 && <p className="mt-1 text-sm" style={{ color: C.muted }}>Total {money(total)}</p>}
            <p className="mt-4 text-sm leading-relaxed">
              {company} will be told right away and will contact you with the next steps.
              {" "}You'll also get a copy by email.
            </p>
            {isStaff && (
              <p className="mt-4 rounded-sm bg-amber-100 px-3 py-2 text-xs text-amber-900">
                You're signed in as staff. This confirms the booking on the guest's behalf and marks the quote Accepted.
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={onClose} disabled={step === "sending"} className="rounded-sm px-4 py-2 text-sm font-semibold opacity-80 hover:opacity-100 disabled:opacity-40">
                Not yet
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={step === "sending"}
                className="inline-flex items-center gap-2 rounded-sm bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-70"
              >
                {step === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {step === "sending" ? "Confirming…" : "Yes, confirm booking"}
              </button>
            </div>
          </>
        )}

        {(step === "done" || step === "already") && (
          <div className="text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-brand" />
            <h2 id="confirm-booking-title" className="mt-3 text-xl font-bold" style={{ color: C.strong }}>
              {step === "done" ? "Booking confirmed!" : "Already confirmed"}
            </h2>
            <p className="mt-3 text-sm leading-relaxed">
              {step === "done"
                ? `${result?.company_name || company} has been notified and will contact you shortly.`
                : `This booking was already confirmed. ${result?.company_name || company} will be in touch.`}
              {step === "done" && result?.guest_copy_sent ? " A copy was sent to your email." : null}
            </p>
            <button type="button" onClick={onClose} className="mt-6 rounded-sm bg-brand px-5 py-2 text-sm font-bold text-white hover:bg-brand-dark">
              Back to the itinerary
            </button>
          </div>
        )}

        {step === "error" && (
          <div className="text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
            <h2 id="confirm-booking-title" className="mt-3 text-lg font-bold" style={{ color: C.strong }}>Not sent yet</h2>
            <p className="mt-3 text-sm leading-relaxed">{error}</p>
            <div className="mt-6 flex justify-center gap-2">
              <button type="button" onClick={onClose} className="rounded-sm px-4 py-2 text-sm font-semibold opacity-80 hover:opacity-100">Close</button>
              <button type="button" onClick={confirm} className="rounded-sm bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-dark">Try again</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
