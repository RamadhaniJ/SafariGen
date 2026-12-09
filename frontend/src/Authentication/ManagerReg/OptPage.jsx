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

export default function VerifyEmailByOTPpage({ email: emailProp }) {
  const location = useLocation();
  const navigate = useNavigate();

  // email inaweza kutoka props au location.state (kutoka register page)
  const email = emailProp || location.state?.email;

  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(""));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");

  const inputRefs = useRef([]);

  // ---------- Redirect kama hakuna email ----------
  useEffect(() => {
    document.title = "OTP Verify | SafariGen";
    if (!email) {
      toast.error("Please register first.");
      navigate("/register", { replace: true });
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
      await api.post("account/users/verify/email-opt", {
        email,
        otp_code: code,
      });

      toast.success("Email verified! 🎉");
      navigate("/company-details", { replace: true });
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
      await api.post("account/users/resend-otp", { email });
      toast.success("New code sent! Check your inbox.");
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
    <div className="min-h-screen bg-[#ECEFDF] text-[#25291E] font-sans selection:bg-[#50583A] selection:text-white relative overflow-hidden">

      {/* Ambient brand washes */}
      <div className="pointer-events-none absolute -top-40 -right-40 w-[520px] h-[520px] bg-[#50583A]/12 blur-[150px]" />
      <div className="pointer-events-none absolute -bottom-40 -left-40 w-[520px] h-[520px] bg-[#C9D49A]/15 blur-[150px]" />

      <div className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">

        {/* ══════════════ THE OPEN BOOK ══════════════ */}
        <div className="relative">

          {/* Stacked page edges peeking out from under the spread */}
          <div
            aria-hidden
            className="hidden lg:block absolute -left-2.5 -right-2.5 top-2.5 -bottom-2.5 bg-[#DFE4CD] border border-[#D2D8BE]"
          />
          <div
            aria-hidden
            className="hidden lg:block absolute -left-5 -right-5 top-5 -bottom-5 bg-[#D6DCC2] border border-[#C7CEB0]"
          />

          {/* Book body — two facing pages, equal height */}
          <div className="relative grid grid-cols-1 lg:grid-cols-5 items-stretch border border-[#D3D9BF] bg-[#FBFCF7] shadow-[0_40px_90px_-45px_rgba(15,42,46,0.6)]">

            {/* ─── LEFT PAGE — Brand & Step Indicator ─── */}
            <aside className="relative lg:col-span-2 min-h-[480px] bg-[#25291E] overflow-hidden">

              {/* Full-bleed image */}
              <img
                src="/lion_image_step_two.webp"
                alt="SafariGen — verify your email"
                className="absolute inset-0 h-full w-full object-cover"
              />

              {/* Legibility overlays */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#181B13] via-[#25291E]/50 to-[#25291E]/10" />
              <div className="absolute inset-0 bg-gradient-to-br from-[#25291E]/45 via-transparent to-transparent" />

              {/* Gutter shadow — inner edge of the left page */}
              <div
                aria-hidden
                className="hidden lg:block absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-black/60 via-black/15 to-transparent z-10"
              />

              {/* Page content */}
              <div className="relative z-10 flex h-full flex-col justify-between gap-10 p-6 sm:p-8 lg:p-10">

                {/* Logo */}
                <Link
                  to="/"
                  className="inline-flex items-center gap-2.5 w-fit focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#50583A]"
                >
                  <BrandMark className="w-9 h-9 shrink-0" />
                  <span className="text-2xl sm:text-3xl font-black tracking-tight text-[#FBFCF7]">
                    Safari<span className="text-[#C9D49A]">Gen</span>
                  </span>
                </Link>

                {/* Headline + value props */}
                <div className="space-y-6">

                  {/* Step badge */}
                  <div className="inline-flex w-fit items-center gap-2.5 border border-[#F4F6EC]/20 bg-[#25291E]/60 px-3.5 py-2 backdrop-blur-md">
                    <Sparkles className="w-3.5 h-3.5 text-[#C9D49A]" />
                    <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C9D49A]">
                      Step 2 / 3
                    </span>
                    <span className="h-3 w-px bg-[#F4F6EC]/25" />
                    <span className="text-[11px] font-semibold text-[#F4F6EC]/85">
                      Verify email
                    </span>
                  </div>

                  <h2 className="font-serif text-[26px] sm:text-[30px] lg:text-[34px] font-bold leading-[1.12] tracking-tight text-[#FBFCF7]">
                    Verify your email to{" "}
                    <span className="italic text-[#C9D49A]">activate</span>{" "}
                    your account.
                  </h2>

                  <div className="space-y-3 text-sm text-[#F4F6EC]/80">
                    {[
                      "Turn raw booking data into clean schedules in seconds.",
                      "Seamless real-time team and group collaboration.",
                      "Direct client-ready handoffs with custom branding.",
                    ].map((feature, i) => (
                      <div key={i} className="flex items-start gap-3">
                        <CheckCircle2 className="w-4.5 h-4.5 mt-0.5 text-[#C9D49A] shrink-0" />
                        <span className="leading-relaxed">{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Copyright footer */}
                <div className="text-[11px] tracking-wide text-[#F4F6EC]/40">
                  © {new Date().getFullYear()} SafariGen Ltd. All rights reserved.
                </div>
              </div>
            </aside>

            {/* ─── RIGHT PAGE — OTP Form ─── */}
            <section className="relative lg:col-span-3 bg-[#FBFCF7] p-6 sm:p-9 lg:p-12">

              {/* Gutter shadow — inner edge of the right page */}
              <div
                aria-hidden
                className="hidden lg:block absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-[#25291E]/10 via-[#25291E]/[0.03] to-transparent pointer-events-none z-10"
              />

              {/* Mobile logo */}
              <div className="lg:hidden mb-6 text-center">
                <Link
                  to="/"
                  className="inline-flex items-center gap-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#50583A]"
                >
                  <BrandMark className="w-9 h-9 shrink-0" />
                  <span className="text-3xl font-black tracking-tight text-[#25291E]">
                    Safari<span className="text-[#50583A]">Gen</span>
                  </span>
                </Link>
              </div>

              {/* Card header */}
              <header className="relative pb-6 mb-7 border-b border-[#DDE2CC]">
                <div className="flex items-center gap-3 mb-3">
                  <span className="h-px w-8 bg-[#50583A]" />
                  <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#3C4330]">
                    Email verification
                  </span>
                </div>

                <div className="flex items-start gap-4">
                  {/* Icon badge */}
                  <div className="w-12 h-12 shrink-0 bg-[#E5EBCF] border border-[#DDE2CC] flex items-center justify-center">
                    <Mail className="w-6 h-6 text-[#3C4330]" />
                  </div>

                  <div className="flex-1">
                    <h1 className="font-serif text-[26px] sm:text-[28px] font-bold tracking-tight text-[#25291E] leading-tight">
                      Check your inbox
                    </h1>
                    <p className="text-xs sm:text-sm text-[#5E6352] mt-1.5 leading-relaxed">
                      We sent a 6-digit code to{" "}
                      <span className="font-semibold text-[#25291E] break-all">
                        {email || "your email"}
                      </span>
                      . The code expires in{" "}
                      <strong className="text-[#25291E]">5 minutes</strong>.
                    </p>
                  </div>
                </div>
              </header>

              <form onSubmit={handleSubmit} className="space-y-6">

                {/* ── OTP inputs ── */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                    Verification code
                  </label>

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
                        className={`w-11 h-14 sm:w-12 sm:h-16 text-center text-2xl font-bold bg-white border text-[#25291E] caret-[#50583A] transition-all duration-200 outline-none focus:ring-2
                          ${
                            error
                              ? "border-[#8E2A1F] focus:border-[#8E2A1F] focus:ring-[#8E2A1F]/20"
                              : digit
                              ? "border-[#50583A]/60 focus:border-[#50583A] focus:ring-[#50583A]/20"
                              : "border-[#DDE2CC] focus:border-[#50583A] focus:ring-[#50583A]/20"
                          }
                          disabled:bg-[#E7EBDA] disabled:text-[#9A9F8C] disabled:cursor-not-allowed
                        `}
                      />
                    ))}
                  </div>
                </div>

                {/* ── Error message ── */}
                {error && (
                  <p className="text-xs text-[#8E2A1F] text-center font-medium animate-in slide-in-from-top-1">
                    {error}
                  </p>
                )}

                {/* ── Verify button ── */}
                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={loading || !codeComplete}
                    className="w-full relative flex items-center justify-center gap-2.5 bg-[#50583A] text-white font-semibold py-3.5 px-6 text-sm sm:text-base
                               transition-all duration-300
                               hover:bg-[#434A30] hover:shadow-xl hover:shadow-[#50583A]/30 hover:-translate-y-0.5
                               active:bg-[#3C4330] active:text-white active:translate-y-0 active:scale-[0.99]
                               disabled:bg-[#E7EBDA] disabled:text-[#9A9F8C] disabled:shadow-none disabled:translate-y-0 disabled:cursor-not-allowed disabled:hover:bg-[#E7EBDA]
                               shadow-lg shadow-[#50583A]/25
                               focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Verifying…
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-5 h-5" />
                        Verify email
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* ── Resend + Change email ── */}
              <div className="flex items-center justify-between text-xs sm:text-sm pt-5 mt-6 border-t border-[#DDE2CC]">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending || cooldown > 0}
                  className="flex items-center gap-1.5 text-[#3C4330] hover:text-[#50583A] font-semibold
                             transition-colors disabled:text-[#9A9F8C] disabled:cursor-not-allowed
                             focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${resending ? "animate-spin" : ""}`}
                  />
                  {cooldown > 0
                    ? `Resend in ${cooldown}s`
                    : resending
                    ? "Sending…"
                    : "Resend code"}
                </button>

                <button
                  type="button"
                  onClick={() => navigate("/register")}
                  className="flex items-center gap-1 text-[#5E6352] hover:text-[#25291E] transition-colors
                             focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change email
                </button>
              </div>

              {/* ── Trust badge ── */}
              <div className="flex items-center justify-center gap-2 pt-5 mt-2 text-[11px] tracking-wide text-[#5E6352]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#50583A]" />
                Secure verification — never share this code with anyone.
              </div>
            </section>

            {/* ─── The Spine ─── */}
            <div
              aria-hidden
              className="hidden lg:block absolute inset-y-0 left-[40%] w-px bg-[#25291E]/20 z-10 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
}