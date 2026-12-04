import { createFileRoute } from "@tanstack/react-router";
import { ReportPage } from "@/features/citizen/reports";

export const Route = createFileRoute("/report/civic")({
  component: () => <ReportPage kind="civic" />,
});
