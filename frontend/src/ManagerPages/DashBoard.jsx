import DashboardHome from "../GlobalShare/Dashboard/DashboardHome";

// Figures and layout live in GlobalShare/Dashboard/DashboardHome.jsx (shared with staff).
export default function ManagerDashboardPage() {
  return <DashboardHome role="MANAGER" base="/dashboard/manager" />;
}
