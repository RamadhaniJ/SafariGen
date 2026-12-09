import DashboardHome from "../GlobalShare/Dashboard/DashboardHome";

// Figures and layout live in GlobalShare/Dashboard/DashboardHome.jsx (shared with managers).
export default function StaffDashboardPage() {
  return <DashboardHome role="STAFF" base="/staff/dashboard" />;
}
