import { createFileRoute } from "@tanstack/react-router";
import { Queue } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/civic/")({ component: () => <Queue kind="civic" /> });
