import { createFileRoute } from "@tanstack/react-router";
import { Home } from "@/features/citizen/home";

export const Route = createFileRoute("/home")({ component: Home });
