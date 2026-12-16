export interface CWConfig {
  companyId: string;
  publicKey: string;
  privateKey: string;
  clientId: string;
  siteUrl: string;
}

export interface CWResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  status?: number;
  retried?: boolean;
  attempts?: number;
  circuitOpen?: boolean;
}

export interface PaginationParams {
  limit?: number;
  offset?: number;
  conditions?: string;
}

export interface Company {
  id: number;
  identifier: string;
  name: string;
  status?: { name: string };
  types?: Array<{ name: string }>;
  [key: string]: unknown;
}

export interface Contact {
  id: number;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  company?: { id: number; name: string };
  [key: string]: unknown;
}

export interface Ticket {
  id: number;
  summary: string;
  status?: { name: string };
  priority?: { name: string };
  company?: { id: number; name: string };
  board?: { id: number; name: string };
  owner?: { identifier: string };
  [key: string]: unknown;
}

export interface TimeEntry {
  id: number;
  chargeToId: number;
  chargeToType: string;
  member?: { identifier: string; name?: string };
  actualHours: number;
  timeStart?: string;
  timeEnd?: string;
  notes?: string;
  workType?: { id: number; name: string };
  workRole?: { id: number; name: string };
  billableOption?: string;
  [key: string]: unknown;
}

export interface Agreement {
  id: number;
  name: string;
  type?: { name: string };
  company?: { id: number; name: string };
  [key: string]: unknown;
}

export interface Configuration {
  id: number;
  name: string;
  type?: { name: string };
  status?: { name: string };
  company?: { id: number; name: string };
  [key: string]: unknown;
}

export interface Member {
  id: number;
  identifier: string;
  firstName: string;
  lastName: string;
  [key: string]: unknown;
}

export interface Board {
  id: number;
  name: string;
  [key: string]: unknown;
}

export interface Activity {
  id: number;
  name: string;
  type?: { name: string };
  status?: { name: string };
  [key: string]: unknown;
}

export interface Project {
  id: number;
  name: string;
  status?: { name: string };
  company?: { id: number; name: string };
  [key: string]: unknown;
}

export interface Opportunity {
  id: number;
  name: string;
  status?: { name: string };
  [key: string]: unknown;
}

export type CWEntity =
  | Company
  | Contact
  | Ticket
  | TimeEntry
  | Agreement
  | Configuration
  | Member
  | Board
  | Activity
  | Project
  | Opportunity;
