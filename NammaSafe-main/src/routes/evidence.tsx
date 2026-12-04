import { createFileRoute } from "@tanstack/react-router";
import { Evidence } from "@/features/citizen/resources";

export const Route = createFileRoute("/evidence")({ component: Evidence });
