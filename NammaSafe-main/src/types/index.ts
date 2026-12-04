export type ReportKind = "safety" | "civic";
export type ComplaintStatus =
  | "Submitted"
  | "Under Review"
  | "Assigned"
  | "In Progress"
  | "Awaiting Information"
  | "Resolved"
  | "Closed";
export type Priority = "Low" | "Medium" | "High" | "Critical";
export type LanguageCode = "en" | "kn" | "hi";

export interface ReportUpdate {
  status: ComplaintStatus;
  at: string;
  note: string;
  author: string;
}

export interface EvidenceItem {
  id: string;
  name: string;
  type: string;
  size: number;
  addedAt: string;
  associatedReportId?: string;
  file?: File;
}

export interface IncidentReport {
  id: string;
  kind: ReportKind;
  title: string;
  category: string;
  description: string;
  status: ComplaintStatus;
  priority: Priority;
  submittedAt: string;
  location: string;
  department?: string;
  assignedTo?: string;
  confidential?: boolean;
  anonymous?: boolean;
  attachments: EvidenceItem[];
  timeline: ReportUpdate[];
}

export interface CivicComplaint extends IncidentReport {
  kind: "civic";
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  primary: boolean;
  verified: boolean;
}

export interface SOSAlert {
  id: string;
  status: "active" | "acknowledged" | "ended" | "failed";
  startedAt: string;
  deliveryStatus: "simulated" | "failed" | "queued" | "sent" | "delivered" | "no recipients";
  endedAt?: string;
  location: string;
  recipients: string[];
  gesture?: boolean;
}

export interface AppNotification {
  id: string;
  category: "SOS" | "Safety report" | "Civic report" | "Contact" | "Safety update";
  title: string;
  detail: string;
  createdAt: string;
  read: boolean;
  sensitive: boolean;
}

export interface DemoUser {
  role: "citizen" | "reviewer" | "officer" | "administrator";
  id: string;
  name: string;
  email: string;
  phone: string;
  language: LanguageCode;
}

export interface CreateReportInput {
  kind: ReportKind;
  title: string;
  category: string;
  description: string;
  priority: Priority;
  location: string;
  confidential?: boolean;
  anonymous?: boolean;
  files?: File[];
  occurredAt?: string;
  landmark?: string;
  department?: string;
}

export interface NewContactInput {
  name: string;
  phone: string;
  relationship: string;
}
