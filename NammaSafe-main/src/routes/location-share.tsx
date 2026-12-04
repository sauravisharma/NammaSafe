import { createFileRoute } from "@tanstack/react-router";
import { LocationShare } from "@/features/citizen/emergency";

export const Route = createFileRoute("/location-share")({ component: LocationShare });
