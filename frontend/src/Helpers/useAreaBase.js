// Start of the links on shared screens (clients, quotes): "/dashboard/manager" or "/staff/dashboard".
// Read from the page address, which is always known, so links never start with "null"
// while the user's role is still loading (or if loading it failed). The role is only a fallback.
import { useLocation } from "react-router-dom";

export const MANAGER_BASE = "/dashboard/manager";
export const STAFF_BASE = "/staff/dashboard";

export default function useAreaBase(userRole) {
  const { pathname } = useLocation();
  if (pathname.startsWith(STAFF_BASE)) return STAFF_BASE;
  if (pathname.startsWith(MANAGER_BASE)) return MANAGER_BASE;
  return userRole === "STAFF" ? STAFF_BASE : MANAGER_BASE;
}
