"use client";

import React from "react";
import { CampaignSettingsDetail } from "@/types/campaign-calls";
import { CallFormatter } from "@/services/call-formatters";

interface CampaignSettingsPanelProps {
  campaign: CampaignSettingsDetail;
}

export default function CampaignSettingsPanel({ campaign }: CampaignSettingsPanelProps) {
  const fields: { label: string; value: string }[] = [
    { label: "Purpose", value: campaign.objective || "—" },
    { label: "Language", value: campaign.language || "—" },
    { label: "Voice ID", value: campaign.ai_voice || "—" },
    { label: "Max retries", value: `${campaign.max_retries}` },
    {
      label: "Scheduled at",
      value: campaign.scheduled_at ? CallFormatter.formatDateTime(campaign.scheduled_at) : "Manual",
    },
    { label: "Created", value: CallFormatter.formatDateTime(campaign.created_at) },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/80 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Configuration</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {fields.map((f) => (
            <div key={f.label} className="rounded-lg border border-slate-100 bg-slate-50/50 p-3.5">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {f.label}
              </dt>
              <dd className="text-sm font-medium text-slate-800 mt-1 break-all">{f.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {campaign.description && (
        <div className="bg-white border border-slate-200/80 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-2">Description</h2>
          <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
            {campaign.description}
          </p>
        </div>
      )}

      <div className="bg-white border border-slate-200/80 rounded-xl p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-2">Call Script / Prompt</h2>
        {campaign.ai_prompt ? (
          <pre className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap font-sans bg-slate-50 border border-slate-100 rounded-lg p-4">
            {campaign.ai_prompt}
          </pre>
        ) : (
          <p className="text-sm text-slate-400">No script configured for this campaign.</p>
        )}
      </div>
    </div>
  );
}
