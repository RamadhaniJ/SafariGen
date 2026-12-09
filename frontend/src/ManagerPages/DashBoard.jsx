import { Link } from "react-router-dom";
import { useEffect } from "react";
import {
  Users,
  Compass,
  UserPlus,
  UserCheck,
  Sparkles,
  ArrowUpRight,
  CreditCard,
  ExternalLink,
  Plus,
  Umbrella,
  UserCircle,
} from "lucide-react";

import { AuthenticationContext } from "../Apis/AuthProvider";
import { useContext } from "react";

export default function ManagerDashboardPage() {
  // Replace with real  user context or backend props

  const {email, fullName , userRole} = useContext(AuthenticationContext);


    useEffect(() => {
        document.title = "Manager | SafariGen";    
        return () => {
          document.title = "SafariGen | Automated Safari Itinerary & Tour Pricing";
        };
      }, []);
    


  const user = { 
    name: fullName,
    email: email,
    role: `${userRole}`,
  };

  const stats = [
    {
      title: "Total Staff Members",
      value: "-",
      change: "- this month",
      icon: Users,
      chipBg: "bg-[#E5EBCF]",
      chipText: "text-[#3C4330]",
      accent: "bg-[#50583A]",
    },
    {
      title: "Active Itineraries",
      value: "-",
      change: "4 pending approval",
      icon: Compass,
      chipBg: "bg-[#E3F1E8]",
      chipText: "text-[#1E5A3B]",
      accent: "bg-[#1E5A3B]",
    },
    {
      title: "Draft Itineraries",
      value: "-",
      change: "Renews in 24 days",
      icon: CreditCard,
      chipBg: "bg-[#F1F4E4]",
      chipText: "text-[#4A5230]",
      accent: "bg-[#C9D49A]",
    },
  ];

 const quickActions = [
  {
    title: "Company Profile",
    description: "Update company details, branding, and core settings.",
    path: "/dashboard/manager/companies",
    icon: Umbrella,
    badge: "Organization",
  },
  {
    title: "Staff Members",
    description: "Invite, manage, or remove staff accounts and permissions.",
    path: "/dashboard/manager/staff",
    icon: Users, 
    badge: "Team",
  },
  {
    title: "Account Profile",
    description: "Update personal details, contact info, and login credentials.",
    path: "/dashboard/manager/profile/manager",
    icon: UserCircle,
    badge: "Personal",
  },
];




  return (
    <div className="min-h-screen bg-[#F4F6EC] text-[#25291E] p-5 sm:p-6 lg:p-10 font-sans antialiased">
      <div className="max-w-7xl mx-auto space-y-10">

        {/* HEADER / WELCOME BAR */}
        <header className="relative overflow-hidden flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 p-6 lg:p-8 rounded-2xl bg-white border border-[#DDE2CC]/80 shadow-[0_1px_2px_rgba(15,42,46,0.04)]">
          {/* Soft accent wash */}
          <div className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-[#F1F4E4] blur-3xl opacity-70" />

          <div className="relative space-y-2">
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#25291E]">
              Manager Dashboard
            </h1>
            <p className="text-sm text-[#5E6352] leading-relaxed">
              Welcome back,{" "}
              <span className="text-[#25291E] font-semibold">{user.name}</span>{" "}
              — here's what's happening today.
            </p>
          </div>

          <div className="relative flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            {/* Single primary action on the screen */}
            <Link
              to="/dashboard/manager/quote/create/gate/"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#50583A] text-white font-medium text-sm px-4 py-2.5 shadow-sm shadow-[#50583A]/20 transition-all duration-200 hover:bg-[#434A30] hover:shadow-md hover:shadow-[#50583A]/25 active:bg-[#3C4330] active:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            >
              <Plus className="w-4 h-4" />
              Generate quote
            </Link>

            {/* Profile badge */}
            <div className="flex items-center gap-3 bg-[#F4F6EC]/70 p-2 pr-4 rounded-xl border border-[#DDE2CC]">
              <div className="w-10 h-10 rounded-lg bg-[#E5EBCF] text-[#3C4330] font-bold flex items-center justify-center text-lg">
                {user.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-semibold text-[#25291E] truncate">
                  {user.name}
                </span>
                <span className="text-[11px] text-[#5E6352] truncate">
                  {email}
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* OVERVIEW / METRICS */}
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold tracking-widest text-[#5E6352] uppercase">
              System Overview
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
            {stats.map((stat, idx) => {
              const Icon = stat.icon;
              return (
                <div
                  key={idx}
                  className="group relative overflow-hidden p-6 rounded-2xl bg-white border border-[#DDE2CC]/80 shadow-[0_1px_2px_rgba(15,42,46,0.04)] transition-all duration-300 hover:border-[#DDE2CC] hover:shadow-[0_4px_20px_-8px_rgba(15,42,46,0.12)] hover:-translate-y-0.5"
                >
                  {/* Subtle top accent bar */}
                  <span
                    className={`absolute top-0 left-0 right-0 h-[3px] ${stat.accent} opacity-80`}
                  />

                  <div className="flex items-start justify-between mb-6">
                    <span className="text-xs font-medium text-[#5E6352] pt-1">
                      {stat.title}
                    </span>
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.chipBg} ${stat.chipText} transition-transform duration-300 group-hover:scale-105`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-3xl font-extrabold tracking-tight text-[#25291E] tabular-nums">
                      {stat.value}
                    </h3>
                    <p className="text-xs text-[#5E6352]">{stat.change}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* QUICK ACTIONS */}
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold tracking-widest text-[#5E6352] uppercase">
              Quick Actions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
            {quickActions.map((action, idx) => {
              const Icon = action.icon;
              return (
                <Link
                  key={idx}
                  to={action.path}
                  className="group relative p-6 rounded-2xl bg-white border border-[#DDE2CC]/80 shadow-[0_1px_2px_rgba(15,42,46,0.04)] transition-all duration-300 hover:border-[#50583A]/40 hover:shadow-[0_4px_20px_-8px_rgba(232,119,46,0.25)] hover:-translate-y-0.5 flex flex-col justify-between focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
                >
                  <div>
                    <div className="flex items-center justify-between mb-6">
                      <div className="w-10 h-10 rounded-xl bg-[#E5EBCF] text-[#3C4330] flex items-center justify-center transition-all duration-300 group-hover:bg-[#50583A] group-hover:text-white group-hover:scale-105">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#4A5230] bg-[#F1F4E4] px-2 py-1 rounded-md">
                        {action.badge}
                      </span>
                    </div>

                    <h3 className="text-lg font-semibold text-[#25291E] transition-colors flex items-center gap-1.5 mb-2">
                      {action.title}
                      <ArrowUpRight className="w-4 h-4 opacity-0 -translate-y-0.5 translate-x-0 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-1 transition-all duration-300 text-[#3C4330]" />
                    </h3>

                    <p className="text-xs text-[#5E6352] leading-relaxed mb-6">
                      {action.description}
                    </p>
                  </div>

                  <span className="text-xs font-medium text-[#3C4330] flex items-center gap-1.5 transition-transform duration-300 group-hover:translate-x-1">
                    Execute action
                    <span aria-hidden>→</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="pt-8 mt-2 border-t border-[#DDE2CC]/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5E6352]">
          <p>© {new Date().getFullYear()} SafariGen Ltd. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link
              to="/terms"
              className="hover:text-[#3C4330] transition-colors flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A] rounded"
            >
              Terms of Service
              <ExternalLink className="w-3 h-3" />
            </Link>
            <Link
              to="/privacy"
              className="hover:text-[#3C4330] transition-colors flex items-center gap-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A] rounded"
            >
              Privacy Policy
              <ExternalLink className="w-3 h-3" />
            </Link>
          </div>
        </footer>

      </div>
    </div>
  );
}