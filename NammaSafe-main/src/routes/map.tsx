import { createFileRoute } from "@tanstack/react-router";
import { MapPage } from "@/features/citizen/resources";

export const Route = createFileRoute("/map")({ component: MapPage });
