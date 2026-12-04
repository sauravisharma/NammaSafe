import { createFileRoute } from "@tanstack/react-router";
import { AdminSos } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/sos")({ component: AdminSos });
