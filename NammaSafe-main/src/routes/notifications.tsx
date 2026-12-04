import { createFileRoute } from "@tanstack/react-router";
import { Notifications } from "@/features/citizen/resources";

export const Route = createFileRoute("/notifications")({ component: Notifications });
