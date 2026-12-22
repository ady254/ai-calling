import {
  CallFilterState,
  CampaignCallRecord,
  TranscriptTurn,
} from "@/types/campaign-calls";

/**
 * Pure domain formatting, parsing, filtering, and export helpers for call logs.
 * Keeps React components focused strictly on presentation (Single Responsibility).
 */
export class CallFormatter {
  static formatDuration(seconds: number | null | undefined): string {
    if (seconds == null || seconds <= 0) return "—";
    const total = Math.round(seconds);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  }

  static formatShortDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  static formatTime(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  static formatDateTime(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  static formatLabel(value: string | null | undefined): string {
    if (!value) return "—";
    return value
      .split(/[_\s-]+/)
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  }

  static parseTranscript(raw: string | null | undefined): TranscriptTurn[] {
    if (!raw) return [];
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const lower = line.toLowerCase();
        if (lower.startsWith("agent:") || lower.startsWith("ai:") || lower.startsWith("assistant:")) {
          return { speaker: "Agent" as const, text: line.slice(line.indexOf(":") + 1).trim() };
        }
        if (lower.startsWith("user:") || lower.startsWith("customer:") || lower.startsWith("caller:")) {
          return { speaker: "Customer" as const, text: line.slice(line.indexOf(":") + 1).trim() };
        }
        return { speaker: "Agent" as const, text: line };
      });
  }

  static filterCalls(calls: CampaignCallRecord[], filters: CallFilterState): CampaignCallRecord[] {
    const q = filters.search.trim().toLowerCase();
    return calls.filter((call) => {
      if (q) {
        const hay = `${call.contact_name ?? ""} ${call.contact_phone ?? ""} ${call.outcome ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.status !== "all" && call.status !== filters.status) {
        return false;
      }
      if (filters.outcome !== "all") {
        if (filters.outcome === "none" && call.outcome) return false;
        if (filters.outcome !== "none" && call.outcome !== filters.outcome) return false;
      }
      if (filters.duration === "short" && call.duration >= 30) return false;
      if (filters.duration === "medium" && (call.duration < 30 || call.duration > 120)) return false;
      if (filters.duration === "long" && call.duration <= 120) return false;
      return true;
    });
  }

  static toCsv(calls: CampaignCallRecord[]): string {
    const headers = ["Name", "Phone", "Status", "Outcome", "Duration (s)", "Summary", "Follow-up", "Called At"];
    const escape = (v: string | number | null | undefined) => {
      const s = v == null ? "" : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = calls.map((c) =>
      [
        c.contact_name ?? "",
        c.contact_phone ?? "",
        c.status,
        c.outcome ?? "",
        c.duration,
        c.summary ?? "",
        c.follow_up ?? "",
        c.created_at ?? "",
      ]
        .map(escape)
        .join(",")
    );
    return [headers.join(","), ...rows].join("\n");
  }

  static toTranscriptTxt(campaignName: string, call: CampaignCallRecord): string {
    const lines = [
      `Campaign: ${campaignName}`,
      `Contact: ${call.contact_name ?? "—"} (${call.contact_phone ?? "—"})`,
      `Status: ${call.status} | Duration: ${CallFormatter.formatDuration(call.duration)} | Called: ${CallFormatter.formatDateTime(call.created_at)}`,
    ];
    if (call.outcome) lines.push(`Outcome: ${CallFormatter.formatLabel(call.outcome)}`);
    if (call.summary) lines.push("", "SUMMARY", call.summary);
    if (call.follow_up) lines.push("", "FOLLOW-UP", call.follow_up);

    const turns = CallFormatter.parseTranscript(call.transcript);
    lines.push("", "CONVERSATION");
    if (turns.length === 0) {
      lines.push("No transcript recorded.");
    } else {
      for (const turn of turns) {
        lines.push(`${turn.speaker}: ${turn.text}`);
      }
    }
    return lines.join("\n");
  }

  static triggerDownload(content: BlobPart, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
