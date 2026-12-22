"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Copy, Loader2, Pause, Play, RefreshCw } from "lucide-react";

import {
  CallFilterState,
  CampaignCallRecord,
  CampaignCallsPayload,
  INITIAL_CALL_FILTERS,
} from "@/types/campaign-calls";
import { CallFormatter } from "@/services/call-formatters";
import { campaignCallsClient } from "@/services/campaign-calls-service";
import CallFiltersBar from "@/components/dashboard/campaigns/CallFiltersBar";
import CampaignCallsTable from "@/components/dashboard/campaigns/CampaignCallsTable";
import CallDetailPanel from "@/components/dashboard/campaigns/CallDetailPanel";
import CampaignSettingsPanel from "@/components/dashboard/campaigns/CampaignSettingsPanel";
import StatusBadge from "@/components/dashboard/campaigns/StatusBadge";
import Pagination, { paginateItems } from "@/components/ui/Pagination";

type DetailTab = "calls" | "settings";
const CALLS_PAGE_SIZE = 15;

export default function CampaignDetailPage() {
  const params = useParams();
  const router = useRouter();
  const campaignId = params.id as string;

  const [payload, setPayload] = useState<CampaignCallsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [tab, setTab] = useState<DetailTab>("calls");
  const [filters, setFilters] = useState<CallFilterState>(INITIAL_CALL_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await campaignCallsClient.getCampaignCalls(campaignId);
      setPayload(data);
    } catch (err: any) {
      setError(err?.response?.data?.detail || err?.message || "Failed to load campaign");
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const calls = payload?.calls ?? [];

  const availableStatuses = useMemo(
    () => Array.from(new Set(calls.map((c) => c.status).filter(Boolean))),
    [calls]
  );

  const availableOutcomes = useMemo(
    () => Array.from(new Set(calls.map((c) => c.outcome).filter((v): v is string => Boolean(v)))),
    [calls]
  );

  const filteredCalls = useMemo(
    () => CallFormatter.filterCalls(calls, filters),
    [calls, filters]
  );

  useEffect(() => {
    setPage(1);
  }, [filters]);

  const pagedCalls = useMemo(
    () => paginateItems(filteredCalls, page, CALLS_PAGE_SIZE),
    [filteredCalls, page]
  );

  const selectedCall: CampaignCallRecord | null = useMemo(
    () => filteredCalls.find((c) => c.id === selectedCallId) ?? null,
    [filteredCalls, selectedCallId]
  );

  const handleToggleRun = async () => {
    if (!payload) return;
    setActionBusy(true);
    try {
      if (payload.campaign.status === "active") {
        await campaignCallsClient.pause(campaignId);
        toast.success("Campaign paused");
      } else {
        await campaignCallsClient.start(campaignId);
        toast.success("Campaign started");
      }
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Action failed");
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (!payload || filteredCalls.length === 0) return;
    const csv = CallFormatter.toCsv(filteredCalls);
    const slug = payload.campaign.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    CallFormatter.triggerDownload(csv, `${slug}-calls.csv`, "text/csv;charset=utf-8");
    toast.success("CSV exported");
  };

  if (loading) {
    return (
      <div className="py-24 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
        <span>Loading campaign…</span>
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-slate-800">Couldn&apos;t load this campaign</p>
        <p className="text-xs text-slate-500">{error || "Campaign not found."}</p>
        <div className="flex items-center justify-center gap-3">
          <Link
            href="/dashboard/campaigns"
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            Back to Campaigns
          </Link>
          <button
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const { campaign, summary } = payload;
  const metaParts: string[] = [];
  if (campaign.objective) metaParts.push(`Purpose: ${campaign.objective}`);
  if (campaign.language) metaParts.push(campaign.language.toUpperCase());
  metaParts.push(`${campaign.max_retries} ${campaign.max_retries === 1 ? "attempt" : "attempts"} per lead`);

  const summaryParts: string[] = [
    `Total ${summary.total_contacts}`,
    `Called ${summary.called}`,
    `Completed ${summary.completed}`,
  ];
  if (summary.failed > 0) summaryParts.push(`Failed ${summary.failed}`);
  if (summary.avg_duration_seconds != null) {
    summaryParts.push(`Avg duration ${CallFormatter.formatDuration(summary.avg_duration_seconds)}`);
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto space-y-6 pb-10">
      {/* Breadcrumb */}
      <nav className="text-xs text-slate-500 flex items-center gap-1.5">
        <Link href="/dashboard/campaigns" className="hover:text-slate-900 transition-colors">
          Campaigns
        </Link>
        <span>/</span>
        <span className="text-slate-700 font-medium truncate">{campaign.name}</span>
      </nav>

      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">{campaign.name}</h1>
            <StatusBadge value={campaign.status} />
          </div>
          <p className="text-sm text-slate-500 mt-1">{metaParts.join(" · ")}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => router.push(`/dashboard/campaigns/duplicate/${campaign.id}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            Duplicate
          </button>
          {campaign.status !== "cancelled" && (
            <button
              onClick={handleToggleRun}
              disabled={actionBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {actionBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : campaign.status === "active" ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {campaign.status === "active" ? "Pause" : "Start campaign"}
            </button>
          )}
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-slate-200">
        <button
          onClick={() => setTab("calls")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
            tab === "calls"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Calls ({calls.length})
        </button>
        <button
          onClick={() => setTab("settings")}
          className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
            tab === "settings"
              ? "border-indigo-600 text-indigo-600"
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          Script and settings
        </button>
      </div>

      {tab === "calls" ? (
        <div className="space-y-4">
          <p className="text-xs text-slate-500 font-medium">{summaryParts.join(" · ")}</p>

          <CallFiltersBar
            filters={filters}
            availableStatuses={availableStatuses}
            availableOutcomes={availableOutcomes}
            onChange={setFilters}
            onExportCsv={handleExportCsv}
            exportDisabled={filteredCalls.length === 0}
          />

          <div
            className={`grid grid-cols-1 gap-5 items-start ${
              selectedCall ? "xl:grid-cols-[minmax(0,1fr)_380px]" : ""
            }`}
          >
            <div className="space-y-0">
              <CampaignCallsTable
                calls={pagedCalls}
                selectedCallId={selectedCall?.id ?? null}
                onSelect={(c) => setSelectedCallId(c.id)}
              />
              {filteredCalls.length > CALLS_PAGE_SIZE && (
                <div className="mt-2 rounded-xl overflow-hidden border border-slate-200/80">
                  <Pagination
                    currentPage={page}
                    totalItems={filteredCalls.length}
                    pageSize={CALLS_PAGE_SIZE}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </div>

            {selectedCall && (
              <CallDetailPanel
                campaignName={campaign.name}
                call={selectedCall}
                onClose={() => setSelectedCallId(null)}
              />
            )}
          </div>
        </div>
      ) : (
        <CampaignSettingsPanel campaign={campaign} />
      )}
    </div>
  );
}
