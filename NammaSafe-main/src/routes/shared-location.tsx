import { createFileRoute } from "@tanstack/react-router";
import { SharedLocation } from "@/features/citizen/emergency";

export const Route = createFileRoute("/shared-location")({ component: SharedLocation });
