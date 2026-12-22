"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  PhoneCall,
  MessageSquare,
  Book,
  Cpu,
  FileText,
  GitMerge,
  Puzzle,
  Settings,
  X,
} from "lucide-react";

// Only pages backed by real data are shown to clients. Analytics and Workflow
// Management are hidden because they have NO backend — Analytics needs revenue/
// cost tracking that isn't captured, and Workflows has no table or engine. Their
// pages/code still exist; restore the nav items here once their backends land,
// so a client never lands on a fabricated dashboard.
const navItems = [
  { name: "Home", href: "/dashboard", icon: Home },
  { name: "Campaigns", href: "/dashboard/campaigns", icon: MessageSquare },
  { name: "Contacts", href: "/dashboard/contacts", icon: Book },
  // { name: "Workflow Management", href: "/dashboard/workflows", icon: GitMerge }, // no backend — hidden
  { name: "Agent Configuration", href: "/dashboard/agents", icon: Puzzle },
  { name: "Settings", href: "/dashboard/settings", icon: Settings },
];

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/30 backdrop-blur-sm z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white lg:bg-white/80 lg:backdrop-blur-xl border-r border-[#6366f1]/10 flex flex-col pt-6 font-sans transform transition-transform duration-300 ease-in-out lg:static lg:h-screen lg:translate-x-0 ${isOpen ? "translate-x-0" : "-translate-x-full"
          }`}
      >
        {/* Logo Section */}
        <div className="flex items-center justify-between px-6 pb-8">
          <div className="flex items-center gap-3">
            <div className="bg-black text-white w-10 h-10 rounded-xl flex items-center justify-center font-bold text-2xl shadow-md border border-[#4f46e5]/20">
              V3
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-[#0f172a] text-lg leading-tight">V3.</span>
              <span className="text-xs text-[#6366f1]/60 font-medium tracking-wide">Customer Experience</span>
            </div>
          </div>
          {/* Mobile close button */}
          <button
            onClick={onClose}
            className="lg:hidden p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={onClose}
                className={`flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-300 ease-in-out group relative overflow-hidden ${isActive
                  ? "bg-[#6366f1]/10 text-[#6366f1] font-medium shadow-sm border border-[#6366f1]/10"
                  : "text-[#334155] hover:bg-[#6366f1]/5 hover:text-[#6366f1]"
                  }`}
              >
                {/* Active Indicator Line (Optional, adds a nice touch) */}
                {isActive && (
                  <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-[#6366f1] rounded-r-full" />
                )}

                <Icon
                  className={`w-[18px] h-[18px] stroke-[2px] transition-colors duration-300 ${isActive ? "text-[#6366f1]" : "text-[#94a3b8] group-hover:text-[#6366f1]"
                    }`}
                />
                <span className={`text-[15px] ${isActive ? "font-semibold" : "font-medium"}`}>
                  {item.name}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* User / Bottom Section */}
        <div className="p-6 mt-auto">
          <div className="flex items-center gap-3 px-4 py-3 bg-[#f8fafc] rounded-2xl border border-slate-200/50 cursor-pointer hover:bg-slate-100 transition-colors">
            <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold border border-indigo-200">
              A
            </div>
            <div className="flex flex-col flex-1 truncate">
              <span className="text-sm font-semibold text-slate-700">Admin User</span>
              <span className="text-[10px] text-slate-400">admin@adnanahmad.ai</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
