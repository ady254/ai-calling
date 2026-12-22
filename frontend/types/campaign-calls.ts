export interface CampaignCallRecord {
  id: string;
  contact_id: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  status: string;
  outcome: string | null;
  summary: string | null;
  follow_up: string | null;
  transcript: string | null;
  duration: number;
  has_recording: boolean;
  recording_endpoint: string | null;
  created_at: string | null;
}

export interface CampaignCallsSummary {
  total_contacts: number;
  called: number;
  completed: number;
  failed: number;
  pending: number;
  avg_duration_seconds: number | null;
}

export interface CampaignSettingsDetail {
  id: string;
  name: string;
  objective: string | null;
  description: string | null;
  language: string;
  status: string;
  ai_prompt: string | null;
  ai_voice: string | null;
  max_retries: number;
  scheduled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface CampaignCallsPayload {
  campaign: CampaignSettingsDetail;
  summary: CampaignCallsSummary;
  calls: CampaignCallRecord[];
}

export interface TranscriptTurn {
  speaker: "Agent" | "Customer";
  text: string;
}

export interface CallFilterState {
  search: string;
  status: string;
  outcome: string;
  duration: "all" | "short" | "medium" | "long";
}

export const INITIAL_CALL_FILTERS: CallFilterState = {
  search: "",
  status: "all",
  outcome: "all",
  duration: "all",
};
