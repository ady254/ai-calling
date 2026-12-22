"use client";

import React from "react";
import { CallFormatter } from "@/services/call-formatters";

interface StatusBadgeProps {
  value: string;
}

const STYLE_MAP: Record<string, string> = {
  active: "bg-indigo-50 text-indigo-700",
  running: "bg-indigo-50 text-indigo-700",
  completed: "bg-emerald-50 text-emerald-700",
  answered: "bg-emerald-50 text-emerald-700",
  confirmed: "bg-emerald-50 text-emerald-700",
  paused: "bg-amber-50 text-amber-700",
  scheduled: "bg-sky-50 text-sky-700",
  started: "bg-indigo-50 text-indigo-700",
  simulated: "bg-slate-100 text-slate-600",
  failed: "bg-rose-50 text-rose-700",
  cancelled: "bg-rose-50 text-rose-700",
  draft: "bg-slate-100 text-slate-600",
};

export default function StatusBadge({ value }: StatusBadgeProps) {
  const key = (value || "").toLowerCase();
  const cls = STYLE_MAP[key] ?? "bg-slate-100 text-slate-600";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cls}`}>
      {CallFormatter.formatLabel(value)}
    </span>
  );
}
