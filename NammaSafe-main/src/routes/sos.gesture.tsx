import { createFileRoute } from "@tanstack/react-router";
import { GestureSos } from "@/features/citizen/gesture-sos";

export const Route = createFileRoute("/sos/gesture")({ component: GestureSos });
