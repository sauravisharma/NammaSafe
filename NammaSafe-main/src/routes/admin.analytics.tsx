import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/analytics")({
  component: () => <Dashboard analytics />,
});
