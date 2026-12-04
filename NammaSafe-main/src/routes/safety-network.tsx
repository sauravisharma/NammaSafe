import { createFileRoute } from "@tanstack/react-router";
import { SafetyNetwork } from "@/features/citizen/safety-network";

export const Route = createFileRoute("/safety-network")({ component: SafetyNetwork });
