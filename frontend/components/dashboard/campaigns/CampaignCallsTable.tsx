"use client";

import React from "react";
import { Play } from "lucide-react";
import { CampaignCallRecord } from "@/types/campaign-calls";
import { CallFormatter } from "@/services/call-formatters";
import StatusBadge from "./StatusBadge";

interface CampaignCallsTableProps {
  calls: CampaignCallRecord[];
  selectedCallId: string | null;
  onSelect: (call: CampaignCallRecord) => void;
}

export default function CampaignCallsTable({
  calls,
  selectedCallId,
  onSelect,
}: CampaignCallsTableProps) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left min-w-[600px]">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/70">
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Name
              </th>
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Phone
              </th>
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Call Status
              </th>
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Outcome
              </th>
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                Duration
              </th>
              <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                Called
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {calls.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                  No calls match the current filters.
                </td>
              </tr>
            ) : (
              calls.map((call) => {
                const isSelected = call.id === selectedCallId;
                return (
                  <tr
                    key={call.id}
                    onClick={() => onSelect(call)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? "bg-indigo-50/70" : "hover:bg-slate-50/80"
                    }`}
                  >
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {call.contact_name || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                      {call.contact_phone || "—"}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge value={call.status} />
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {call.outcome ? CallFormatter.formatLabel(call.outcome) : "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-slate-700 whitespace-nowrap">
                      <span className="inline-flex items-center justify-end gap-2">
                        {CallFormatter.formatDuration(call.duration)}
                        {call.has_recording && (
                          <Play className="w-3.5 h-3.5 fill-indigo-600 text-indigo-600 shrink-0" />
                        )}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right text-slate-500 whitespace-nowrap tabular-nums">
                      {CallFormatter.formatTime(call.created_at)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
