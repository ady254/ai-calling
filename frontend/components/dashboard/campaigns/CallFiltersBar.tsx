"use client";

import React from "react";
import { Download, Search } from "lucide-react";
import { CallFilterState } from "@/types/campaign-calls";
import { CallFormatter } from "@/services/call-formatters";

interface CallFiltersBarProps {
  filters: CallFilterState;
  availableStatuses: string[];
  availableOutcomes: string[];
  onChange: (next: CallFilterState) => void;
  onExportCsv: () => void;
  exportDisabled: boolean;
}

export default function CallFiltersBar({
  filters,
  availableStatuses,
  availableOutcomes,
  onChange,
  onExportCsv,
  exportDisabled,
}: CallFiltersBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            placeholder="Search name or phone"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={filters.status}
          onChange={(e) => onChange({ ...filters, status: e.target.value })}
          aria-label="Filter by call status"
          className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Call status</option>
          {availableStatuses.map((s) => (
            <option key={s} value={s}>
              {CallFormatter.formatLabel(s)}
            </option>
          ))}
        </select>

        <select
          value={filters.outcome}
          onChange={(e) => onChange({ ...filters, outcome: e.target.value })}
          aria-label="Filter by outcome"
          className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Outcome</option>
          {availableOutcomes.map((o) => (
            <option key={o} value={o}>
              {CallFormatter.formatLabel(o)}
            </option>
          ))}
          <option value="none">No outcome</option>
        </select>

        <select
          value={filters.duration}
          onChange={(e) =>
            onChange({ ...filters, duration: e.target.value as CallFilterState["duration"] })
          }
          aria-label="Filter by duration"
          className="px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-indigo-500"
        >
          <option value="all">Duration</option>
          <option value="short">Under 30s</option>
          <option value="medium">30s – 2m</option>
          <option value="long">Over 2m</option>
        </select>
      </div>

      <button
        onClick={onExportCsv}
        disabled={exportDisabled}
        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
      >
        <Download className="w-3.5 h-3.5" />
        Export CSV
      </button>
    </div>
  );
}
