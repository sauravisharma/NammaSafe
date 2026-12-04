import { createFileRoute } from "@tanstack/react-router";
import { Review } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/incidents/$id")({ component: SafetyReviewRoute });

function SafetyReviewRoute() {
  const { id } = Route.useParams();
  return <Review kind="safety" id={id} />;
}
