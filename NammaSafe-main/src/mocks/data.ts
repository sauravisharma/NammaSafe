import type { AppNotification, EmergencyContact, IncidentReport } from "@/types";

export const demoUser = {
  id: "demo-citizen-01",
  name: "Asha Rao",
  email: "asha@example.test",
  phone: "+91 98765 43210",
  language: "en" as const,
};

export const demoContacts: EmergencyContact[] = [
  {
    id: "contact-1",
    name: "Meera Rao",
    phone: "+91 98800 12458",
    relationship: "Sister",
    primary: true,
    verified: true,
  },
  {
    id: "contact-2",
    name: "Nisha Menon",
    phone: "+91 98450 21640",
    relationship: "Friend",
    primary: false,
    verified: true,
  },
];

export const demoReports: IncidentReport[] = [
  {
    id: "NS-SF-2408",
    kind: "safety",
    title: "Repeated messages from an unknown number",
    category: "Cyber harassment",
    description: "Unwanted messages received over several evenings. No immediate danger reported.",
    status: "In Progress",
    priority: "Medium",
    submittedAt: "2026-11-24T10:20:00.000Z",
    location: "Indiranagar, Bengaluru",
    department: "Safety review team",
    assignedTo: "Reviewer 02",
    confidential: true,
    attachments: [],
    timeline: [
      {
        status: "Submitted",
        at: "2026-11-24T10:20:00.000Z",
        note: "Demonstration report received.",
        author: "NammaSafe demo",
      },
      {
        status: "Under Review",
        at: "2026-11-24T11:05:00.000Z",
        note: "A reviewer opened this report.",
        author: "Reviewer 02",
      },
      {
        status: "In Progress",
        at: "2026-11-25T08:30:00.000Z",
        note: "Follow-up information is being reviewed.",
        author: "Reviewer 02",
      },
    ],
  },
  {
    id: "NS-CV-1172",
    kind: "civic",
    title: "Streetlight out near the bus stop",
    category: "Broken streetlights",
    description: "The lamp has been off for several nights, leaving the footpath dim.",
    status: "Assigned",
    priority: "High",
    submittedAt: "2026-11-22T16:40:00.000Z",
    location: "12th Main Road, Indiranagar",
    department: "Street lighting",
    assignedTo: "Civic reviewer 01",
    attachments: [],
    timeline: [
      {
        status: "Submitted",
        at: "2026-11-22T16:40:00.000Z",
        note: "Demonstration civic report received.",
        author: "NammaSafe demo",
      },
      {
        status: "Assigned",
        at: "2026-11-23T09:10:00.000Z",
        note: "Assigned to the Street lighting demo department.",
        author: "Civic reviewer 01",
      },
    ],
  },
];

export const demoNotifications: AppNotification[] = [
  {
    id: "notice-1",
    category: "Safety report",
    title: "A report is in progress",
    detail: "Your safety report NS-SF-2408 has an update.",
    createdAt: "2026-11-25T08:30:00.000Z",
    read: false,
    sensitive: true,
  },
  {
    id: "notice-2",
    category: "Civic report",
    title: "A department was assigned",
    detail: "NS-CV-1172 is with the Street lighting demo department.",
    createdAt: "2026-11-23T09:10:00.000Z",
    read: false,
    sensitive: false,
  },
  {
    id: "notice-3",
    category: "Safety update",
    title: "Stay aware after dark",
    detail: "Use a trusted contact and share your route when helpful.",
    createdAt: "2026-11-20T15:00:00.000Z",
    read: true,
    sensitive: false,
  },
];
