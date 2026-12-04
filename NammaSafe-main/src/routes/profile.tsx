import { createFileRoute } from "@tanstack/react-router";
import { Profile } from "@/features/citizen/account";

export const Route = createFileRoute("/profile")({ component: Profile });
