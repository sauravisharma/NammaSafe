import { createFileRoute } from "@tanstack/react-router";
import { ActiveSos } from "@/features/citizen/emergency";

export const Route = createFileRoute("/sos/active")({ component: ActiveSos });
