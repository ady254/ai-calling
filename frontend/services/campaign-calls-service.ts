import { api } from "@/services/api";
import { CampaignCallsPayload } from "@/types/campaign-calls";

/**
 * Typed HTTP gateway for campaign call logs and execution controls.
 */
export class CampaignCallsClient {
  async getCampaignCalls(campaignId: string): Promise<CampaignCallsPayload> {
    const res = await api.get<CampaignCallsPayload>(`/call/campaign/${campaignId}/calls`);
    return res.data;
  }

  async fetchRecordingBlob(recordingEndpoint: string): Promise<Blob> {
    const res = await api.get<Blob>(recordingEndpoint, { responseType: "blob" });
    return res.data;
  }

  async start(campaignId: string): Promise<void> {
    await api.post(`/call/campaign/${campaignId}/start`);
  }

  async pause(campaignId: string): Promise<void> {
    await api.post(`/call/campaign/${campaignId}/pause`);
  }

  async stop(campaignId: string): Promise<void> {
    await api.post(`/call/campaign/${campaignId}/stop`);
  }
}

export const campaignCallsClient = new CampaignCallsClient();
