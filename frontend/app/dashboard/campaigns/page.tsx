"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Pause, Play, Search, Trash2 } from "lucide-react";

import { useCampaigns } from "@/hooks/useCampaign";
import { Campaign } from "@/types/campaign";
import { CallFormatter } from "@/services/call-formatters";
import { campaignCallsClient } from "@/services/campaign-calls-service";
import StatusBadge from "@/components/dashboard/campaigns/StatusBadge";
import Pagination, { paginateItems } from "@/components/ui/Pagination";

const PAGE_SIZE = 10;

type StatusTab = "all" | "active" | "completed" | "draft";

const TABS: { id: StatusTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "draft", label: "Drafts" },
];

export default function CampaignsPage() {
  const router = useRouter();
  const { campaigns, loading, error, removeCampaign, refresh } = useCampaigns();
  const [activeTab, setActiveTab] = useState<StatusTab>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  const safeCampaigns: Campaign[] = Array.isArray(campaigns) ? campaigns : [];

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return safeCampaigns.filter((c) => {
      if (activeTab === "active" && !["active", "scheduled", "paused"].includes(c.status)) return false;
      if (activeTab === "completed" && c.status !== "completed") return false;
      if (activeTab === "draft" && c.status !== "draft") return false;
      if (q) {
        const hay = `${c.name} ${c.objective ?? ""} ${c.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [safeCampaigns, activeTab, search]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, search]);

  const pagedCampaigns = useMemo(
    () => paginateItems(filteredCampaigns, page, PAGE_SIZE),
    [filteredCampaigns, page]
  );

  const handleToggleRun = async (e: React.MouseEvent, campaign: Campaign) => {
    e.stopPropagation();
    setBusyId(campaign.id);
    try {
      if (campaign.status === "active") {
        await campaignCallsClient.pause(campaign.id);
        toast.success("Campaign paused");
      } else {
        await campaignCallsClient.start(campaign.id);
        toast.success("Campaign started");
      }
      await refresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "Action failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (e: React.MouseEvent, campaign: Campaign) => {
    e.stopPropagation();
    toast(`Delete "${campaign.name}"?`, {
      action: {
        label: "Delete",
        onClick: async () => {
          setBusyId(campaign.id);
          try {
            await removeCampaign(campaign.id);
            toast.success("Campaign deleted");
          } catch (err: any) {
            toast.error(err?.response?.data?.detail || "Failed to delete campaign");
          } finally {
            setBusyId(null);
          }
        },
      },
      cancel: { label: "Cancel", onClick: () => {} },
    });
  };

  return (
    <div className="w-full max-w-[1400px] mx-auto space-y-6 pb-10">
      <header className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Campaigns</h1>
          <p className="text-sm text-slate-500 mt-1">
            Select a campaign to view its calls, recordings, transcripts, and script settings.
          </p>
        </div>
        <Link
          href="/dashboard/campaigns/create"
          className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 transition-colors self-start"
        >
          New campaign
        </Link>
      </header>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200">
        <div className="flex items-center gap-6">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-indigo-600 text-indigo-600"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative pb-2 sm:pb-2.5 w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search campaign or purpose"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
          <span>Loading campaigns…</span>
        </div>
      ) : error ? (
        <div className="bg-white border border-rose-200 rounded-xl p-6 text-sm text-rose-700">
          {error}
        </div>
      ) : (
        <div className="bg-white border border-slate-200/80 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70">
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Campaign
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Purpose
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Contacts
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Calls
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Avg Duration
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Last Run
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-sm text-slate-400">
                      No campaigns found.
                    </td>
                  </tr>
                ) : (
                  pagedCampaigns.map((c) => {
                    const callsCount = c.calls_count ?? 0;
                    const isBusy = busyId === c.id;

                    return (
                      <tr
                        key={c.id}
                        onClick={() => router.push(`/dashboard/campaigns/${c.id}`)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{c.name}</td>
                        <td className="py-3.5 px-4 text-slate-600">{c.objective || "—"}</td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                          {c.contact_count.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                          {callsCount > 0 ? callsCount.toLocaleString() : "—"}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                          {CallFormatter.formatDuration(c.avg_duration_seconds)}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                          {CallFormatter.formatShortDate(c.last_run_at)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge value={c.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {c.status !== "completed" && c.status !== "cancelled" && (
                              <button
                                onClick={(e) => handleToggleRun(e, c)}
                                disabled={isBusy}
                                title={c.status === "active" ? "Pause campaign" : "Start campaign"}
                                className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : c.status === "active" ? (
                                  <Pause className="w-4 h-4" />
                                ) : (
                                  <Play className="w-4 h-4" />
                                )}
                              </button>
                            )}
                            <button
                              onClick={(e) => handleDelete(e, c)}
                              disabled={isBusy}
                              title="Delete campaign"
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={page}
            totalItems={filteredCampaigns.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}
