import type { ComplaintStatus } from "@/types";

export const emergencyHelplines = [
  { name: "National Emergency Number", number: "112", availability: "24 hours" },
  { name: "Women Helpline", number: "181", availability: "Availability may vary by region" },
] as const;

export const locationShareDurations = [
  { label: "15 minutes", minutes: 15 },
  { label: "30 minutes", minutes: 30 },
  { label: "1 hour", minutes: 60 },
  { label: "Until manually stopped", minutes: null },
] as const;

export const complaintStatuses: ComplaintStatus[] = [
  "Submitted",
  "Under Review",
  "Assigned",
  "In Progress",
  "Awaiting Information",
  "Resolved",
  "Closed",
];

export const incidentCategories = [
  "Harassment",
  "Stalking",
  "Domestic violence",
  "Physical assault",
  "Cyber harassment",
  "Threatening behaviour",
  "Unsafe public environment",
  "Other",
] as const;

export const civicCategories = [
  "Broken streetlights",
  "Unsafe roads",
  "Potholes",
  "Garbage accumulation",
  "Damaged footpaths",
  "Unsafe public infrastructure",
  "Obstructing vehicles",
  "Public sanitation",
  "Other civic concern",
] as const;
