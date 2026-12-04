import { createFileRoute } from "@tanstack/react-router";
import { Settings } from "@/features/citizen/account";

export const Route = createFileRoute("/settings")({ component: Settings });
