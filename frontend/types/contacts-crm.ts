export type CRMStatus =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'qualified'
  | 'booked'
  | 'won'
  | 'lost';

export interface ContactNote {
  id: string;
  text: string;
  time: string;
}

export interface CRMContact {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  industry: string;
  leadScore: number;
  status: CRMStatus;
  lastContact: string | null;
  assignedAgent: string;
  nextAction: string;
  tags: string[];
  assignedCampaign: string;
  lastCallSummary: string;
  nextFollowUp: string;
  notes: ContactNote[];
  conversionProbability: number;
  aiRecommendations: string[];
}

export type ContactKPIIcon =
  | 'total'
  | 'qualified'
  | 'followups'
  | 'appointments'
  | 'customers'
  | 'score';

export interface ContactKPI {
  id: string;
  label: string;
  value: string;
  hint?: string;
  icon: ContactKPIIcon;
}

export interface PipelineStage {
  id: CRMStatus;
  label: string;
  count: number;
}

export interface FilterOption {
  id: string;
  label: string;
  count?: number;
}

export interface ContactFilterConfig {
  statuses: FilterOption[];
  scoreRanges: FilterOption[];
  industries: FilterOption[];
  tags: FilterOption[];
  lastContacted: FilterOption[];
}

export interface ContactFilters {
  statuses: string[];
  scoreRanges: string[];
  industries: string[];
  tags: string[];
  lastContacted: string | null;
  search: string;
}

export const EMPTY_FILTERS: ContactFilters = {
  statuses: [],
  scoreRanges: [],
  industries: [],
  tags: [],
  lastContacted: null,
  search: '',
};

export interface ContactsData {
  contacts: CRMContact[];
  kpis: ContactKPI[];
  pipeline: PipelineStage[];
  filterConfig: ContactFilterConfig;
}
