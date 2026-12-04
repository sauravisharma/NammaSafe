import { createFileRoute } from "@tanstack/react-router";
import { Reports } from "@/features/citizen/reports";

export const Route = createFileRoute("/reports/")({ component: Reports });
