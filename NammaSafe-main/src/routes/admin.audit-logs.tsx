import { createFileRoute } from "@tanstack/react-router";
import { AuditLogs } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/audit-logs")({ component: AuditLogs });
