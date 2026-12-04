import { createFileRoute } from "@tanstack/react-router";
import { Voice } from "@/features/citizen/voice";

export const Route = createFileRoute("/report/voice")({ component: Voice });
