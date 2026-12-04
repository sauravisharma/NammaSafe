import { Badge } from "@/components/ui/badge";
import type { ComplaintStatus, Priority } from "@/types";

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  const style =
    status === "Resolved" || status === "Closed"
      ? "border-success/20 bg-success/10 text-success"
      : status === "In Progress" || status === "Assigned"
        ? "border-primary/20 bg-primary/10 text-primary"
        : status === "Awaiting Information"
          ? "border-warning/25 bg-warning/10 text-warning-foreground"
          : "border-border bg-muted text-muted-foreground";
  return (
    <Badge variant="outline" className={`font-medium ${style}`}>
      {status}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const style =
    priority === "Critical" || priority === "High"
      ? "border-destructive/20 bg-destructive/10 text-destructive"
      : priority === "Medium"
        ? "border-warning/25 bg-warning/10 text-warning-foreground"
        : "border-border bg-muted text-muted-foreground";
  return (
    <Badge variant="outline" className={`font-medium ${style}`}>
      {priority}
    </Badge>
  );
}
