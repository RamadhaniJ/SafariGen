import { useState, useContext } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Globe,
  Inbox,
  BedDouble,
  LayoutDashboard,
  UserCircle,
  Compass,
  Settings,
  LogOut,
  UserCheck2, 
  MessageCircle,
  Menu,  
  X,  
  ChevronLeft,
  ChevronRight,
  Umbrella,
  User2,
  LayoutTemplate,
  ScrollText,
  Library,
  FileCheck2
} from "lucide-react";
import { AuthenticationContext } from "../Apis/AuthProvider";
import BrandMark from "../Component/BrandMark";

export default function ManagerSideBar() {
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  // The menu in groups, each with a heading (a thin line when the menu is collapsed)
  const navGroups = [
    { title: null, items: [
      { name: "Dashboard", path: "/dashboard/manager", icon: LayoutDashboard },
    ] },
    { title: "Sales", items: [
      { name: "Quotes", path: "/dashboard/manager/quotes/list/", icon: Compass },
      { name: "Create Quote", path: "/dashboard/manager/quote/create/gate/", icon: MessageCircle },
      { name: "Clients", path: "/dashboard/manager/clients/list/", icon: User2 },
      { name: "Website requests", path: "/dashboard/manager/website-requests", icon: Inbox },
      { name: "Accommodations", path: "/dashboard/manager/accommodations", icon: BedDouble },
      { name: "Content library", path: "/dashboard/manager/content-library", icon: Library },
    ] },
    { title: "Quote settings", items: [
      { name: "Style design", path: "/dashboard/manager/style-design", icon: LayoutTemplate },
      { name: "Quote terms", path: "/dashboard/manager/quote-terms", icon: ScrollText },
      { name: "Terms & conditions", path: "/dashboard/manager/terms-conditions", icon: FileCheck2 },
      { name: "Website card", path: "/dashboard/manager/website-card", icon: Globe },
    ] },
    { title: "Company & team", items: [
      { name: "Company", path: "/dashboard/manager/companies", icon: Umbrella },
      { name: "Staff", path: "/dashboard/manager/staff", icon: UserCheck2 },
      { name: "Profile", path: "/dashboard/manager/profile/manager", icon: UserCircle },
      { name: "Settings", path: "/dashboard/manager/settings", icon: Settings },
    ] },
  ];

 const {email,fullName, userRole, Logout} = useContext(AuthenticationContext);
  
  const handleLogout = async () => {
    await Logout();
    navigate("/", {replace : true})
  };

  return (
    <>
      {/* Mobile Overlay Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-[#25291E]/70 backdrop-blur-sm z-40 md:hidden transition-opacity"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Mobile Toggle Button */}
      <button
        onClick={() => setIsMobileOpen(true)}
        className="fixed top-4 left-4 z-30 md:hidden p-2.5 rounded-full bg-[#25291E] text-[#F4F6EC] border border-[#DDE2CC]/20 shadow-lg hover:bg-[#343A2A] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
        aria-label="Open sidebar"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Sidebar Container */}
      <aside
        className={`
          fixed md:sticky top-0 left-0 h-screen z-50 md:z-30
          flex flex-col
          bg-[#25291E]
          border-r border-[#DDE2CC]/15
          transition-all duration-300 ease-in-out
          ${isMobileOpen ? "translate-x-0 w-72" : "-translate-x-full md:translate-x-0"}
          ${isCollapsed ? "md:w-20" : "md:w-72"}
        `}
      >
        {/* Header: Logo & Toggle */}
        <div className="flex items-center justify-between p-4 border-b border-[#DDE2CC]/15 min-h-[73px]">
          <div
            className={`flex items-center gap-3 overflow-hidden transition-all duration-300 ${
              isCollapsed ? "md:w-0 md:opacity-0" : "md:w-auto md:opacity-100"
            }`}
          >
            <BrandMark className="w-9 h-9 flex-shrink-0" />
            <span className="text-xl font-black tracking-tight text-[#F4F6EC] whitespace-nowrap">
              Safari<span className="text-[#C9D49A]">Gen</span>
            </span>
          </div>

          {/* Desktop Collapse/Expand Toggle */}
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="hidden md:flex p-1.5  hover:bg-[#343A2A] text-[#F4F6EC]/70 hover:text-[#F4F6EC] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>

          {/* Mobile Close Button */}
          <button
            onClick={() => setIsMobileOpen(false)}
            className="md:hidden p-1.5  hover:bg-[#343A2A] text-[#F4F6EC]/70 hover:text-[#F4F6EC] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A]"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-3">
          {navGroups.map((group, gi) => (
          <div key={group.title || "main"} className={gi ? "mt-5" : ""}>
            {group.title && (
              isCollapsed ? (
                <div className="hidden md:block mx-2 mb-2 border-t border-[#DDE2CC]/15" />
              ) : null
            )}
            {group.title && (
              <p className={`px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C9D49A]/80 ${isCollapsed ? "md:hidden" : ""}`}>
                {group.title}
              </p>
            )}
            <div className="space-y-1">
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/dashboard/manager"}
                onClick={() => setIsMobileOpen(false)}
                className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A] "
              >
                {({ isActive }) => (
                  <div
                    className={`
                      group relative flex items-center gap-3 px-3 py-2 text-sm font-medium transition-all duration-200
                      ${
                        isActive
                          ? "bg-[#50583A] text-white shadow-sm shadow-[#50583A]/20"
                          : "text-[#F4F6EC]/70 hover:text-[#F4F6EC] hover:bg-[#343A2A]"
                      }
                    `}
                  >
                    <Icon
                      className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 ${
                        isActive
                          ? "text-[#25291E] scale-110"
                          : "text-[#F4F6EC]/70 group-hover:text-[#F4F6EC]"
                      }`}
                    />

                    <span
                      className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${
                        isCollapsed ? "md:w-0 md:opacity-0" : "md:w-auto md:opacity-100"
                      }`}
                    >
                      {item.name}
                    </span>

                    {isActive && !isCollapsed && (
                      <div className="ml-auto w-1.5 h-1.5 rounded-full bg-[#25291E]" />
                    )}

                    {/* Tooltip when collapsed */}
                    {isCollapsed && (
                      <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-[#343A2A] text-[#F4F6EC] text-xs font-medium  opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap z-50 border border-[#DDE2CC]/20 shadow-xl">
                        {item.name}
                      </div>
                    )}
                  </div>
                )}
              </NavLink>
            );
          })}
            </div>
          </div>
          ))}
        </nav>

        {/* Footer: User Profile & Logout */}
        <div className="p-4 border-t border-[#DDE2CC]/15 space-y-3">
          {/* User Profile Card */}
          <div
            className={`flex items-center gap-3 p-2  bg-[#343A2A] border border-[#DDE2CC]/10 transition-all duration-300 ${
              isCollapsed ? "md:justify-center md:pl-5 md:py-1" : "md:justify-start"
            }`}
          >
            <div className="w-9 h-9  bg-[#E5EBCF] border border-[#DDE2CC]/20 flex items-center justify-center text-[#3C4330] font-bold text-sm flex-shrink-0 shadow-sm">
              {fullName.charAt(0).toUpperCase()}
            </div>
            <div
              className={`overflow-hidden transition-all duration-300 ${
                isCollapsed ? "md:w-0 md:opacity-0" : "md:w-auto md:opacity-100"
              }`}
            >
              <p className="text-sm font-semibold text-[#F4F6EC] truncate">{fullName}</p>
              <p className="text-xs text-[#F4F6EC]/60 truncate">{userRole?.toLowerCase()} Member</p>

            </div>
          </div>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#F4F6EC]/70 hover:text-[#FBE5E2] hover:bg-[#8E2A1F]/20 border border-transparent hover:border-[#8E2A1F]/30 transition-all duration-200 group relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#50583A] ${
              isCollapsed ? "md:justify-center" : "md:justify-between"
            }`}
          >
            <div className="flex items-center gap-3">
              <LogOut className="w-5 h-5 flex-shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5" />
              <span
                className={`whitespace-nowrap overflow-hidden transition-all duration-300 ${
                  isCollapsed ? "md:w-0 md:opacity-0" : "md:w-auto md:opacity-100"
                }`}
              >
                Log Out
              </span>
            </div>

            {!isCollapsed && (
              <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
            )}

            {/* Tooltip for logout when collapsed */}
            {isCollapsed && (
              <div className="absolute left-full ml-2 px-2.5 py-1.5 bg-[#343A2A] text-[#FBE5E2] text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap z-50 border border-[#DDE2CC]/20 shadow-xl">
                Log Out
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}