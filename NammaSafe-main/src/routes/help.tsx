import { createFileRoute } from "@tanstack/react-router";
import { Help } from "@/features/citizen/account";

export const Route = createFileRoute("/help")({ component: Help });
