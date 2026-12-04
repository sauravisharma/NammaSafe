import { createFileRoute } from "@tanstack/react-router";
import { Sos } from "@/features/citizen/emergency";

export const Route = createFileRoute("/sos/")({ component: Sos });
