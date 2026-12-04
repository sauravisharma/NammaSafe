import { createFileRoute } from "@tanstack/react-router";
import { AdminEvidence } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/evidence")({ component: AdminEvidence });
