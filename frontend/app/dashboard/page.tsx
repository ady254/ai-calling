"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Loader2,
  PhoneCall,
  CheckCircle2,
  XCircle,
  Clock,
  Megaphone,
  Users,
  RefreshCw,
} from "lucide-react";
import { api } from "@/services/api";
import EmptyState from "@/components/dashboard/overview/EmptyState";

interface AnalyticsData {
  total_calls: number;
  completed_calls: number;
  failed_calls: number;
  average_duration_seconds: number;
  active_campaigns: number;
  total_contacts: number;
  call_trends: { date: string; calls: number }[];
}

function formatDuration(seconds: number): string {
  const s = Math.round(seconds || 0);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

export default function Dashboard() {
  const [stats, setStats] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<AnalyticsData>("/call/analytics");
      setStats(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good Morning";
    if (hour < 18) return "Good Afternoon";
    return "Good Evening";
  };

  const hasData =
    stats &&
    (stats.total_calls > 0 || stats.active_campaigns > 0 || stats.total_contacts > 0);

  const maxTrend = stats?.call_trends?.length
    ? Math.max(...stats.call_trends.map((d) => d.calls), 1)
    : 1;

  return (
    <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pb-10">
      <header className="pb-6 border-b border-slate-100">
        <h1 className="text-3xl md:text-4xl font-semibold text-slate-800 tracking-tight font-sans">
          {getGreeting()}
        </h1>
        <p className="text-slate-500 mt-2 text-sm md:text-base font-medium max-w-2xl">
          Live summary of your outbound calls, campaigns, and contacts.
        </p>
      </header>

      {loading ? (
        <div className="w-full flex items-center justify-center py-20">
          <div className="flex items-center gap-2 text-indigo-500 text-sm font-semibold">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading analytics…</span>
          </div>
        </div>
      ) : error || !stats ? (
        <div className="w-full bg-white rounded-2xl border border-slate-200/70 p-10 text-center">
          <p className="text-sm font-semibold text-slate-700 mb-1">Couldn&apos;t load dashboard analytics</p>
          <p className="text-xs text-slate-400 mb-5">{error || "Unable to reach the backend."}</p>
          <button
            onClick={fetchDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      ) : !hasData ? (
        <EmptyState />
      ) : (
        <div className="space-y-8">
          {/* Real KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                label: "Total Calls",
                value: stats.total_calls.toLocaleString(),
                icon: <PhoneCall className="w-5 h-5 text-indigo-500" />,
              },
              {
                label: "Completed Calls",
                value: stats.completed_calls.toLocaleString(),
                icon: <CheckCircle2 className="w-5 h-5 text-emerald-500" />,
              },
              {
                label: "Failed Calls",
                value: stats.failed_calls.toLocaleString(),
                icon: <XCircle className="w-5 h-5 text-rose-500" />,
              },
              {
                label: "Average Duration",
                value: formatDuration(stats.average_duration_seconds),
                icon: <Clock className="w-5 h-5 text-indigo-500" />,
              },
              {
                label: "Active Campaigns",
                value: stats.active_campaigns.toLocaleString(),
                icon: <Megaphone className="w-5 h-5 text-indigo-500" />,
              },
              {
                label: "Total Contacts",
                value: stats.total_contacts.toLocaleString(),
                icon: <Users className="w-5 h-5 text-indigo-500" />,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-white p-6 border border-slate-200/70 shadow-[0_12px_35px_-18px_rgba(15,23,42,0.24)] flex items-start justify-between"
              >
                <div>
                  <span className="text-slate-400 font-medium text-sm">{card.label}</span>
                  <div className="text-3xl font-semibold text-slate-800 mt-2 tracking-tight tabular-nums">
                    {card.value}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                  {card.icon}
                </div>
              </div>
            ))}
          </div>

          {/* Real 7-day call volume */}
          <div className="bg-white rounded-2xl border border-slate-200/70 p-6 shadow-[0_12px_35px_-18px_rgba(15,23,42,0.24)]">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-base font-semibold text-slate-800">Last 7 Days Call Volume</h2>
                <p className="text-xs text-slate-400 mt-1">Actual outbound calls logged per day.</p>
              </div>
              <Link
                href="/dashboard/campaigns"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
              >
                View Campaigns →
              </Link>
            </div>
            <div className="grid grid-cols-7 gap-3 items-end h-40 pt-4">
              {stats.call_trends.map((pt) => {
                const pct = Math.round((pt.calls / maxTrend) * 100);
                return (
                  <div key={pt.date} className="flex flex-col items-center gap-2 h-full justify-end">
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      {pt.calls}
                    </span>
                    <div className="w-full max-w-[44px] bg-slate-100 rounded-lg h-24 flex items-end overflow-hidden">
                      <div
                        className="w-full bg-indigo-500 rounded-lg transition-all"
                        style={{ height: `${Math.max(pct, pt.calls > 0 ? 8 : 0)}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-slate-400 font-medium">{pt.date}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
