import { createFileRoute } from "@tanstack/react-router";
import { Onboarding } from "@/features/citizen/account";

export const Route = createFileRoute("/onboarding")({ component: Onboarding });
