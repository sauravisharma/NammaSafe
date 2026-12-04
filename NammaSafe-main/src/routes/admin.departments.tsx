import { createFileRoute } from "@tanstack/react-router";
import { Departments } from "@/features/admin/portal";

export const Route = createFileRoute("/admin/departments")({ component: Departments });
