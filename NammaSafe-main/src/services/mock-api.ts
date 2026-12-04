import { apiRequest, useMockApi } from "@/services/api";
import type { ComplaintStatus, CreateReportInput } from "@/types";

function pause<T>(value: T, delay = 650): Promise<T> {
  return new Promise((resolve) => window.setTimeout(() => resolve(value), delay));
}

export async function submitDemoReport(input: CreateReportInput) {
  if (!useMockApi) {
    return apiRequest<{ id: string; submittedAt: string; status: ComplaintStatus }>(
      input.kind === "safety" ? "/incidents" : "/civic-complaints",
      {
        method: "POST",
        body: JSON.stringify({ ...input, files: input.files?.map((file) => file.name) }),
      },
    );
  }
  const now = new Date().toISOString();
  const prefix = input.kind === "safety" ? "NS-SF" : "NS-CV";
  const id = `${prefix}-${Date.now().toString().slice(-6)}`;
  return pause({ id, submittedAt: now, status: "Submitted" as ComplaintStatus });
}

export async function activateDemoSos() {
  if (!useMockApi) {
    return apiRequest<{ id: string; startedAt: string; deliveryStatus: "simulated" }>(
      "/sos/activate",
      {
        method: "POST",
        body: JSON.stringify({ demonstration: true }),
      },
    );
  }
  return pause({
    id: `SOS-${Date.now().toString().slice(-6)}`,
    startedAt: new Date().toISOString(),
    deliveryStatus: "simulated" as const,
  });
}

export async function updateDemoReportStatus(id: string, status: ComplaintStatus, reason: string) {
  if (!useMockApi) {
    return apiRequest<{ status: ComplaintStatus; at: string }>(`/admin/reports/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status, reason }),
    });
  }
  return pause({ status, at: new Date().toISOString() }, 450);
}
