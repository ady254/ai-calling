import { api } from "@/services/api";

export interface PromptFAQItem {
  question: string;
  answer: string;
}

export interface PromptTemplateOption {
  id: string;
  name: string;
  summary: string;
  default_collect_fields: string[];
  default_fallback: string;
}

export interface IndustryOption {
  id: string;
  name: string;
  description: string;
  templates: PromptTemplateOption[];
}

export interface AssemblePromptPayload {
  industry_id: string;
  template_id: string;
  company_name?: string;
  agent_name?: string;
  goal?: string;
  language: "en" | "hi" | "ar";
  voice_gender: "female" | "male";
  tone: "warm" | "professional" | "concise";
  faqs: PromptFAQItem[];
  collect_fields: string[];
  fallback_rule?: string;
}

export interface GeneratePromptPayload {
  notes: string;
  company_name?: string;
  language: "en" | "hi" | "ar";
  voice_gender: "female" | "male";
  tone: "warm" | "professional" | "concise";
}

export interface AssembledPromptResult {
  system_prompt: string;
  opening_line: string;
  word_count: number;
}

export async function listPromptIndustries(): Promise<IndustryOption[]> {
  const res = await api.get<IndustryOption[]>("/agent/templates");
  return res.data;
}

export async function assemblePrompt(payload: AssemblePromptPayload): Promise<AssembledPromptResult> {
  const res = await api.post<AssembledPromptResult>("/agent/prompt/assemble", payload);
  return res.data;
}

export async function generatePromptWithAI(payload: GeneratePromptPayload): Promise<AssembledPromptResult> {
  const res = await api.post<AssembledPromptResult>("/agent/prompt/generate", payload);
  return res.data;
}
