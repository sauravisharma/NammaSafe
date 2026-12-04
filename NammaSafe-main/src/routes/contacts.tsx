import { createFileRoute } from "@tanstack/react-router";
import { Contacts } from "@/features/citizen/resources";

export const Route = createFileRoute("/contacts")({ component: Contacts });
