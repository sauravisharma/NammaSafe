import { createFileRoute } from "@tanstack/react-router";
import { Auth } from "@/features/citizen/account";

export const Route = createFileRoute("/login")({ component: () => <Auth mode="login" /> });
