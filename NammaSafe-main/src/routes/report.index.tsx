import { createFileRoute } from "@tanstack/react-router";
import { ReportHub } from "@/features/citizen/reports";

export const Route = createFileRoute("/report/")({ component: ReportHub });
