import { createFileRoute } from "@tanstack/react-router";
import { Auth } from "@/features/citizen/account";

export const Route = createFileRoute("/admin/login")({ component: () => <Auth mode="admin" /> });
