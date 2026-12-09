import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../../Apis/api";

import {
  Mail,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Loader2,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import BrandMark from "../../Component/BrandMark";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60; // seconds

export default function EnterOTPToResetPasswordPage({ email: emailProp }) {
  const location = useLocation();
  const navigate = useNavigate();


  const email = emailProp || location.state?.email || sessionStorage.getItem("reset_email")

  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");

  const inputRefs = useRef([]);

  // ---------- Redirect kama hakuna email ----------
  useEffect(() => {
    document.title = "Forgot password | SafariGen";  
    if (!email) {
      toast.error("Please enter your email first.");
      navigate("/reset-password", { replace: true });
    }
  }, [email, navigate]);

  // ---------- Auto-focus input ya kwanza ----------
  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  // ---------- Cooldown countdown ----------
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // ---------- Handle typing ----------
  const handleChange = (index, value) => {
    // Chukua digit ya mwisho tu (kama mtu ametype haraka)
    const cleaned = value.replace(/\D/g, "");
    if (!cleaned && value !== "") return;

    const next = [...digits];
    next[index] = cleaned.slice(-1);
    setDigits(next);
    setError("");

    // Sogeza mbele kama digit imewekwa
    if (cleaned && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit kama zote zimejazwa
    if (next.every((d) => d !== "")) {
      submitOTP(next.join(""));
    }
  };

  // ---------- Handle backspace ----------
  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (digits[index]) {
        // Futa digit ya sasa
        const next = [...digits];
        next[index] = "";
        setDigits(next);
      } else if (index > 0) {
        // Rudi nyuma na futa
        const next = [...digits];
        next[index - 1] = "";
        setDigits(next);
        inputRefs.current[index - 1]?.focus();
      }
      setError("");
    }

    // Arrow keys navigation
    if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // ---------- Handle paste (6-digit code nzima) ----------
  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!pasted) return;

    const next = Array(OTP_LENGTH).fill("");
    pasted.split("").forEach((d, i) => (next[i] = d));
    setDigits(next);
    setError("");

    // Focus input ya mwisho iliyojaa
    const lastIndex = Math.min(pasted.length, OTP_LENGTH - 1);
    inputRefs.current[lastIndex]?.focus();

    if (pasted.length === OTP_LENGTH) {
      submitOTP(pasted);
    }
  };

  // ---------- Submit OTP ----------
  const submitOTP = async (code) => {
    if (code.length !== OTP_LENGTH) {
      setError("Please enter the complete 6-digit code.");
      return;
    }

    setLoading(true);
    setError("");

    try { 
     const resp =  await api.post("account/users/password-reset/opt", {
        email,
        otp_code: code,
      });

    sessionStorage.setItem("reset_token", resp.data.reset_token);

      toast.success(`${resp.data.message}! 🎉`);

      navigate("/reset-password-confirmation", 
        { 
             state: { reset_token :  resp.data.reset_token },
             replace: true 

            }
    );
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        err?.response?.data?.otp_code?.[0] ||
        "Invalid or expired code. Try again.";

      setError(msg);
      toast.error(msg);

      setDigits(Array(OTP_LENGTH).fill(""));
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };



  const handleSubmit = (e) => {
    e.preventDefault();
    submitOTP(digits.join(""));
  };

  // ---------- Resend OTP ----------
  const handleResend = async () => {
    if (cooldown > 0 || resending) return;

    setResending(true);
    try { 
     const resp =   await api.post("account/users/password-reset/resend", { email });
      toast.success(resp.data.message);
      setCooldown(RESEND_COOLDOWN);
      setDigits(Array(OTP_LENGTH).fill(""));
      inputRefs.current[0]?.focus();
    } catch (err) {
      const retryAfter = err?.response?.data?.retry_after;
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "Could not resend code. Try again.";
      toast.error(msg);
      if (retryAfter) setCooldown(retryAfter);
    } finally {
      setResending(false);
    }
  };

  const codeComplete = digits.every((d) => d !== "");

 
  return (
  <div className="min-h-screen bg-[#F4F6EC] text-[#25291E] flex font-sans selection:bg-[#50583A] selection:text-white relative overflow-hidden">

    {/* Ambient brand washes */}
    <div className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] bg-[#50583A]/12 blur-[150px]" />
    <div className="pointer-events-none absolute -bottom-40 -right-40 w-[520px] h-[520px] bg-[#C9D49A]/18 blur-[150px]" />
    <div className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-[400px] h-[400px] bg-[#E5EBCF]/40 blur-[120px]" />

    <div className="w-full flex items-center justify-center p-5 sm:p-8 lg:p-12 relative z-10">
      <div className="w-full max-w-md">

        {/* Brand mark */}
        <Link
          to="/"
          className="flex items-center justify-center gap-2.5 mb-8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#50583A] rounded"
        >
          <BrandMark className="w-9 h-9 shrink-0" />
          <span className="text-3xl font-black tracking-tight text-[#25291E]">
            Safari<span className="text-[#50583A]">Gen</span>
          </span>
        </Link>

        {/* Card */}
        <div className="relative bg-white rounded-2xl border border-[#DDE2CC] shadow-[0_8px_32px_-12px_rgba(15,42,46,0.12)] p-7 sm:p-9">

          {/* Header */}
          <div className="text-center space-y-3 mb-8">
            {/* Icon badge with soft glow */}
            <div className="flex justify-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-2xl bg-[#50583A]/25 blur-md" />
                <div className="relative w-14 h-14 rounded-2xl bg-[#E5EBCF] border border-[#50583A]/25 flex items-center justify-center">
                  <Mail className="w-6 h-6 text-[#3C4330]" />
                </div>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#25291E]">
              Check your inbox
            </h2>

            <p className="text-[#5E6352] text-sm leading-relaxed max-w-xs mx-auto">
              We sent a 6-digit code to{" "}
              <span className="font-semibold text-[#25291E] break-all">
                {email || "your email"}
              </span>
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* OTP inputs */}
            <div
              className="flex items-center justify-center gap-2 sm:gap-3"
              onPaste={handlePaste}
            >
              {digits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => (inputRefs.current[i] = el)}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  onFocus={(e) => e.target.select()}
                  disabled={loading}
                  aria-label={`OTP digit ${i + 1}`}
                  className={`w-11 h-14 sm:w-12 sm:h-16 text-center text-2xl font-bold rounded-xl bg-white border-2 text-[#25291E] caret-[#50583A] transition-all duration-200 outline-none
                    ${
                      error
                        ? "border-[#8E2A1F] focus:border-[#8E2A1F] focus:ring-4 focus:ring-[#8E2A1F]/15"
                        : digit
                        ? "border-[#50583A]/60 focus:border-[#50583A] focus:ring-4 focus:ring-[#50583A]/15 shadow-sm shadow-[#50583A]/10"
                        : "border-[#DDE2CC] focus:border-[#50583A] focus:ring-4 focus:ring-[#50583A]/15 focus:-translate-y-0.5"
                    }
                    disabled:bg-[#E7EBDA] disabled:text-[#9A9F8C] disabled:cursor-not-allowed
                  `}
                />
              ))}
            </div>

            {/* Error message */}
            {error && (
              <div className="flex items-center justify-center gap-2 text-sm text-[#8E2A1F] font-medium bg-[#FBE5E2] border border-[#8E2A1F]/20 rounded-xl px-3 py-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#8E2A1F] shrink-0" />
                {error}
              </div>
            )}

            {/* Verify button — Savannah night text on ember (WCAG-safe) */}
            <button
              type="submit"
              disabled={loading || !codeComplete}
              className="w-full py-3.5 px-4 rounded-xl bg-[#50583A] text-white font-semibold text-sm
                         hover:bg-[#434A30] shadow-lg shadow-[#50583A]/25 transition-all
                         hover:shadow-xl hover:shadow-[#50583A]/30 hover:-translate-y-0.5
                         active:bg-[#3C4330] active:text-white active:translate-y-0 active:scale-[0.99]
                         disabled:bg-[#E7EBDA] disabled:text-[#9A9F8C] disabled:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2 cursor-pointer
                         focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Verify code
                </>
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-6">
            <span className="h-px flex-1 bg-[#DDE2CC]" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#5E6352]">
              Didn't get it?
            </span>
            <span className="h-px flex-1 bg-[#DDE2CC]" />
          </div>

          {/* Resend + Change email */}
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || cooldown > 0}
              className="flex items-center gap-1.5 text-[#3C4330] hover:text-[#50583A] font-semibold
                         transition-colors disabled:text-[#9A9F8C] disabled:cursor-not-allowed
                         rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`}
              />
              {cooldown > 0
                ? `Resend in ${cooldown}s`
                : resending
                ? "Sending..."
                : "Resend code"}
            </button>

            <button
              type="button"
              onClick={() => navigate("/reset-password")}
              className="flex items-center gap-1 text-[#5E6352] hover:text-[#25291E] transition-colors
                         rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Change email
            </button>
          </div>
        </div>

        {/* Trust badge */}
        <div className="flex items-center justify-center gap-2 text-[11px] text-[#5E6352] mt-6">
          <ShieldCheck className="w-3.5 h-3.5 text-[#50583A]" />
          Secure verification — never share this code with anyone.
        </div>

        {/* Copyright */}
        <p className="text-center text-[11px] text-[#5E6352]/70 mt-4">
          © {new Date().getFullYear()} SafariGen Ltd. All rights reserved.
        </p>
      </div>
    </div>
  </div>
)
}