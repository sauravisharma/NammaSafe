import { createFileRoute } from "@tanstack/react-router";
import { ReportDetail } from "@/features/citizen/reports";

export const Route = createFileRoute("/reports/$id")({ component: CitizenReportRoute });

function CitizenReportRoute() {
  const { id } = Route.useParams();
  return <ReportDetail id={id} />;
}
