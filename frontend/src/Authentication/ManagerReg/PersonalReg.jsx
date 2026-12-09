
import { useState , useEffect} from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import api from "../../Apis/api";

import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  Loader2,
  User2Icon,
  ShieldCheck,
} from "lucide-react";
import BrandMark from "../../Component/BrandMark";



export default function PersonalDetailStep1Page() {
  const navigate = useNavigate();

  const [fName, setFName] = useState("");
  const [lName, setLName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // ---------- Clear individual errors ----------
  const clearError = (field) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  // ---------- Validation ----------
  const validate = () => {
    const newErrors = {};
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!fName.trim() || fName.trim().length < 2) {
      newErrors.fName = "Enter your first name (at least 2 characters).";
    }
    if (!lName.trim() || lName.trim().length < 2) {
      newErrors.lName = "Enter your last name (at least 2 characters).";
    }

    if (!email.trim()) {
      newErrors.email = "Enter your email address.";
    } else if (!emailRegex.test(email.trim())) {
      newErrors.email = "Enter a valid email address.";
    }

    if (!password) {
      newErrors.password = "Enter your password.";
    } else if (password.length < 8) {
      newErrors.password = "Password must be at least 8 characters.";
    }

    if (!confirmPassword) {
      newErrors.confirmPassword = "Confirm your password.";
    } else if (password !== confirmPassword) {
      newErrors.confirmPassword = "Passwords do not match.";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  useEffect(() => {
    document.title = "Sign Up | SafariGen";


    return () => {
      document.title = "SafariGen | Automated Safari Itinerary & Tour Pricing";
    };
  }, []);

  // ---------- Submit ----------
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validate()) {
      toast.error("Please fix the validation errors below.");
      return;
    }

    setLoading(true);

    try {
      const payload = {
        full_name: `${fName.trim()} ${lName.trim()}`,
        email: email.trim().toLowerCase(),
        password1: password,
        password2: confirmPassword,
      };

      await api.post("account/users/register", payload);

      toast.success("Account created! Check your email for the OTP.");


      navigate("/verify-email", {
        state: { email: payload.email },
        replace: true,
      });

    } catch (error) {
      let apiMessage = "Registration failed. Please try again.";

      if (error?.response?.data) {
        const data = error.response.data;

        if (typeof data === "string") {
          apiMessage = data;
        } else if (data.detail) {
          apiMessage = Array.isArray(data.detail)
            ? data.detail.join(" ")
            : data.detail;
        } else if (typeof data === "object") {
          const firstKey = Object.keys(data)[0];
          if (firstKey) {
            const firstError = data[firstKey];
            const fieldName =
              firstKey.charAt(0).toUpperCase() + firstKey.slice(1);

            if (Array.isArray(firstError)) {
              apiMessage = `${fieldName}: ${firstError[0]}`;
            } else if (typeof firstError === "string") {
              apiMessage = `${fieldName}: ${firstError}`;
            }
          }
        }
      } else if (error?.message) {
        apiMessage = error.message;
      }

      toast.error(apiMessage);
    } finally {
      setLoading(false);
    }
  };


  const inputBase =
    "w-full pl-11 pr-4 py-3 bg-white border text-sm text-[#25291E] placeholder:text-[#5E6352]/50 transition-all duration-200 focus:outline-none focus:ring-2";
  const inputOk =
    "border-[#DDE2CC] focus:border-[#50583A] focus:ring-[#50583A]/20";
  const inputErr =
    "border-[#8E2A1F] focus:border-[#8E2A1F] focus:ring-[#8E2A1F]/20";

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

            {/* ─── LEFT PAGE — Brand & Value Prop ─── */}
            <aside className="relative lg:col-span-2 min-h-[480px] bg-[#25291E] overflow-hidden">

              {/* Full-bleed image */}
              <img
                src="/Honey_moons.webp"
                alt="SafariGen — create your account"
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
                      Step 1 / 3
                    </span>
                    <span className="h-3 w-px bg-[#F4F6EC]/25" />
                    <span className="text-[11px] font-semibold text-[#F4F6EC]/85">
                      Personal info
                    </span>
                  </div>

                  <h2 className="font-serif text-[26px] sm:text-[30px] lg:text-[34px] font-bold leading-[1.12] tracking-tight text-[#FBFCF7]">
                    Start your journey to{" "}
                    <span className="italic text-[#C9D49A]">
                      automated itinerary
                    </span>{" "}
                    workflows.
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
                  © {new Date().getFullYear()} SafariGen. All rights reserved.
                </div>
              </div>
            </aside>

            {/* ─── RIGHT PAGE — Sign Up Form ─── */}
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
                    Create account
                  </span>
                </div>

                <h1 className="font-serif text-[26px] sm:text-[30px] font-bold tracking-tight text-[#25291E]">
                  Create your account
                </h1>

                <p className="text-xs sm:text-sm text-[#5E6352] mt-1.5">
                  Already have an account?{" "}
                  <Link
                    to="/"
                    className="text-[#3C4330] hover:text-[#50583A] font-semibold transition-colors border-b border-dashed border-[#3C4330]/40 hover:border-[#50583A] focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                  >
                    Sign in
                  </Link>
                </p>
              </header>

              <form onSubmit={handleSubmit} className="space-y-5" noValidate>

                {/* ── First + Last name ── */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                      First name <span className="text-[#3C4330]">*</span>
                    </label>
                    <div className="relative group">
                      <User2Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] transition-colors group-focus-within:text-[#50583A]" />
                      <input
                        type="text"
                        value={fName}
                        onChange={(e) => {
                          setFName(e.target.value);
                          clearError("fName");
                        }}
                        placeholder="Juma"
                        autoComplete="given-name"
                        className={`${inputBase} ${errors.fName ? inputErr : inputOk}`}
                      />
                    </div>
                    {errors.fName && (
                      <p className="text-xs text-[#8E2A1F] mt-1 animate-in slide-in-from-top-1">
                        {errors.fName}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                      Last name <span className="text-[#3C4330]">*</span>
                    </label>
                    <div className="relative group">
                      <User2Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] transition-colors group-focus-within:text-[#50583A]" />
                      <input
                        type="text"
                        value={lName}
                        onChange={(e) => {
                          setLName(e.target.value);
                          clearError("lName");
                        }}
                        placeholder="Mushi"
                        autoComplete="family-name"
                        className={`${inputBase} ${errors.lName ? inputErr : inputOk}`}
                      />
                    </div>
                    {errors.lName && (
                      <p className="text-xs text-[#8E2A1F] mt-1 animate-in slide-in-from-top-1">
                        {errors.lName}
                      </p>
                    )}
                  </div>
                </div>

                {/* ── Email ── */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                    Email address <span className="text-[#3C4330]">*</span>
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] transition-colors group-focus-within:text-[#50583A]" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        clearError("email");
                      }}
                      placeholder="juma@gmail.com"
                      autoComplete="email"
                      className={`${inputBase} ${errors.email ? inputErr : inputOk}`}
                    />
                  </div>
                  {errors.email && (
                    <p className="text-xs text-[#8E2A1F] mt-1 animate-in slide-in-from-top-1">
                      {errors.email}
                    </p>
                  )}
                </div>

                {/* ── Password ── */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                    Password <span className="text-[#3C4330]">*</span>
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] transition-colors group-focus-within:text-[#50583A]" />
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        clearError("password");
                      }}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={`${inputBase} pr-11 ${errors.password ? inputErr : inputOk}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5E6352] hover:text-[#25291E] transition-colors focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="text-xs text-[#8E2A1F] mt-1 animate-in slide-in-from-top-1">
                      {errors.password}
                    </p>
                  )}
                </div>

                {/* ── Confirm Password ── */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#25291E]/80 uppercase tracking-wider">
                    Confirm password <span className="text-[#3C4330]">*</span>
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E6352] transition-colors group-focus-within:text-[#50583A]" />
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        clearError("confirmPassword");
                      }}
                      placeholder="••••••••"
                      autoComplete="new-password"
                      className={`${inputBase} pr-11 ${
                        errors.confirmPassword ? inputErr : inputOk
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((s) => !s)}
                      aria-label={
                        showConfirmPassword ? "Hide password" : "Show password"
                      }
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5E6352] hover:text-[#25291E] transition-colors focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-xs text-[#8E2A1F] mt-1 animate-in slide-in-from-top-1">
                      {errors.confirmPassword}
                    </p>
                  )}
                </div>

                {/* ── Submit ── */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading}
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
                        Creating account…
                      </>
                    ) : (
                      <>
                        Continue
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>

                {/* ── Trust badge ── */}
                <div className="flex items-center justify-center gap-2 pt-1 text-[11px] tracking-wide text-[#5E6352]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#50583A]" />
                  Your data is encrypted and never shared.
                </div>

                {/* ── Terms ── */}
                <p className="text-center text-[11px] text-[#5E6352] leading-relaxed">
                  By signing up, you agree to our{" "}
                  <a
                    href="#"
                    className="underline text-[#3C4330] hover:text-[#50583A] transition-colors focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                  >
                    Terms of Service
                  </a>{" "}
                  and{" "}
                  <a
                    href="#"
                    className="underline text-[#3C4330] hover:text-[#50583A] transition-colors focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
              </form>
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