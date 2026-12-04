import { createFileRoute } from "@tanstack/react-router";
import { ReportPage } from "@/features/citizen/reports";

export const Route = createFileRoute("/report/incident")({
  component: () => <ReportPage kind="safety" />,
});
