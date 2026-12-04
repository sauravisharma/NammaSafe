import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "@/context/app-context";
import { Button } from "@/components/ui/button";
import { useMockApi } from "@/services/api";
import { CitizenFrame } from "@/components/layout/citizen-frame";

export function Screen({
  title,
  subtitle,
  active,
  allowGuest = false,
  children,
}: {
  title?: string;
  subtitle?: string;
  active: string;
  allowGuest?: boolean;
  children: ReactNode;
}) {
  const { account, sessionReady, sessionError, restoreSession, dataError, reloadData } = useApp();
  if (!useMockApi && !allowGuest) {
    if (!sessionReady)
      return (
        <p className="ns-auth-shell" role="status">
          Checking your session…
        </p>
      );
    if (sessionError)
      return (
        <main className="ns-auth-shell gap-3">
          <ErrorNotice message={sessionError} />
          <Button className="w-fit" onClick={() => void restoreSession()}>
            Retry
          </Button>
          <Link to="/help">Emergency helplines</Link>
        </main>
      );
    if (account?.role !== "citizen")
      return (
        <main className="ns-auth-shell gap-4">
          <h1 className="text-2xl font-bold">NammaSafe</h1>
          <Button asChild>
            <Link to="/login">Citizen sign in</Link>
          </Button>
          <Link to="/help">Emergency helplines</Link>
        </main>
      );
  }
  return (
    <CitizenFrame active={active}>
      {dataError && !allowGuest && (
        <div className="mb-4 grid gap-2">
          <ErrorNotice message={dataError} />
          <Button className="w-fit" variant="outline" onClick={() => void reloadData()}>
            Retry loading
          </Button>
        </div>
      )}
      {title && (
        <div className="ns-screen-title">
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      )}
      {children}
    </CitizenFrame>
  );
}

export function LinkCard({
  to,
  icon: Icon,
  title,
  detail,
  tone = "bg-secondary text-primary",
}: {
  to: NonNullable<LinkProps["to"]>;
  icon: LucideIcon;
  title: string;
  detail: string;
  tone?: string;
}) {
  return (
    <Link to={to} className="ns-panel ns-action-card">
      <span className="ns-icon-button">
        <Icon size={18} />
      </span>
      <span>
        <h3>{title}</h3>
        <p>{detail}</p>
      </span>
      <ArrowUpRight size={15} className="text-muted-foreground" />
    </Link>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      {label}
      {children}
    </label>
  );
}

export function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(
    new Date(value),
  );
}
