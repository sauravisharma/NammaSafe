import { createFileRoute } from "@tanstack/react-router";
import { Review } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/civic/$id")({ component: CivicReviewRoute });

function CivicReviewRoute() {
  const { id } = Route.useParams();
  return <Review kind="civic" id={id} />;
}
