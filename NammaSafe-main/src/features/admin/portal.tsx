import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  ClipboardList,
  FileSearch,
  Landmark,
  LayoutDashboard,
  Menu,
  Settings2,
  ShieldCheck,
  Siren,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApp } from "@/context/app-context";
import { complaintStatuses } from "@/lib/safety-constants";
import { apiRequest, json, useMockApi } from "@/services/api";
import type { ComplaintStatus, EvidenceItem, IncidentReport, ReportKind, SOSAlert } from "@/types";
import { EvidencePreview } from "@/features/citizen/resources";
import { ErrorNotice, Field, formatDate } from "@/features/citizen/shared";

const links = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard },
  { to: "/admin/incidents", label: "Safety incidents", icon: ClipboardList },
  { to: "/admin/civic", label: "Civic complaints", icon: Landmark },
  { to: "/admin/sos", label: "SOS monitor", icon: Siren, admin: true },
  { to: "/admin/evidence", label: "Evidence", icon: FileSearch },
  { to: "/admin/departments", label: "Departments", icon: Landmark },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/audit-logs", label: "Audit log", icon: Activity, admin: true },
  { to: "/admin/settings", label: "Settings", icon: Settings2 },
] as const;

type Department = { id: string; name: string };
type Analytics = {
  total: number;
  pending: number;
  activeSos: number | null;
  safety: number;
  civic: number;
  resolved: number;
  averageMinutes: number | null;
  departments: { name: string; count: number }[];
};
type ReviewDetail = IncidentReport & { notes?: { id: string; note: string; at: string }[] };

function useAdminQuery<T>(path: string, enabled = true) {
  const { account } = useApp();
  return useQuery({
    queryKey: ["private", account?.id, "admin", path],
    enabled: enabled && !useMockApi && !!account && account.role !== "citizen",
    queryFn: ({ signal }) => apiRequest<T>("/admin" + path, { signal }),
    refetchInterval: 8000,
  });
}

function AdminFrame({
  title,
  children,
  administrator = false,
}: {
  title: string;
  children: ReactNode;
  administrator?: boolean;
}) {
  const { account, sessionReady, sessionError, restoreSession, signIn } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  if (!sessionReady)
    return (
      <main className="p-6">
        <p role="status">Checking reviewer session…</p>
      </main>
    );
  if (sessionError)
    return (
      <main className="grid gap-3 p-6">
        <ErrorNotice message={sessionError} />
        <Button className="w-fit" onClick={() => void restoreSession()}>
          Retry
        </Button>
      </main>
    );
  if (!account || account.role === "citizen")
    return (
      <main className="mx-auto grid max-w-md gap-4 p-6">
        <h1 className="text-2xl font-bold">NammaSafe reviewer portal</h1>
        <p className="text-sm text-muted-foreground">
          Sign in with an authorized reviewer account.
        </p>
        {useMockApi ? (
          <Button
            onClick={() =>
              void signIn("reviewer@example.test", "").then(() => navigate({ to: "/admin" }))
            }
          >
            Enter reviewer demo
          </Button>
        ) : (
          <Button asChild>
            <Link to="/admin/login">Reviewer sign in</Link>
          </Button>
        )}
        <Link className="text-primary" to="/home">
          Citizen app
        </Link>
      </main>
    );
  return (
    <div className="min-h-svh lg:flex">
      <aside
        className={
          "border-b border-border bg-card p-4 lg:min-h-svh lg:border-r " +
          (collapsed ? "lg:w-20" : "lg:w-64")
        }
      >
        <div className="flex items-center justify-between gap-3">
          <Link
            to="/admin"
            aria-label="NammaSafe reviewer home"
            className="flex items-center gap-2 font-bold text-primary"
          >
            <ShieldCheck size={25} />
            {!collapsed && "NammaSafe Review"}
          </Link>
          <Button
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            size="icon"
            variant="ghost"
            onClick={() => setCollapsed(!collapsed)}
          >
            <Menu />
          </Button>
        </div>
        <nav
          aria-label="Reviewer navigation"
          className="mt-3 flex gap-2 overflow-x-auto lg:flex-col"
        >
          {links
            .filter(
              (entry) => !("admin" in entry) || account.role === "administrator" || useMockApi,
            )
            .map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                aria-label={label}
                activeOptions={{ exact: to === "/admin" }}
                activeProps={{ className: "bg-secondary text-primary" }}
                className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-secondary"
              >
                <Icon size={17} />
                {!collapsed && label}
              </Link>
            ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-7 lg:p-9">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              {useMockApi ? "Mock demonstration" : account.name + " · " + account.role}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">{title}</h1>
          </div>
          <Button asChild variant="outline">
            <Link to="/home">Citizen app</Link>
          </Button>
        </header>
        {administrator && account.role !== "administrator" && !useMockApi ? (
          <ErrorNotice message="Administrator access is required." />
        ) : (
          children
        )}
      </main>
    </div>
  );
}

function useAction() {
  const { account } = useApp();
  const query = useQueryClient();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => void | Promise<unknown>) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await action();
      await query.invalidateQueries({ queryKey: ["private", account?.id, "admin"] });
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The operation failed.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

export function Dashboard({ analytics = false }: { analytics?: boolean }) {
  const { reports, activeSos } = useApp();
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [department, setDepartment] = useState("");
  const [since, setSince] = useState("");
  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (category.trim()) query.set("category", category.trim());
  if (department) query.set("department", department);
  if (since) query.set("since", since);
  const response = useAdminQuery<Analytics>("/analytics?" + query.toString());
  const departments = useAdminQuery<Department[]>("/departments");
  const reportRows = useMockApi
    ? reports.filter(
        (item) =>
          (!status || item.status === status) &&
          (!category || item.category.toLowerCase().includes(category.toLowerCase())) &&
          (!since || item.submittedAt >= since),
      )
    : [];
  const mockTotals = useMockApi
    ? {
        total: reportRows.length,
        pending: reportRows.filter(({ status }) => !["Resolved", "Closed"].includes(status)).length,
        activeSos: activeSos?.status === "active" ? 1 : 0,
        safety: reportRows.filter((item) => item.kind === "safety").length,
        civic: reportRows.filter((item) => item.kind === "civic").length,
        resolved: reportRows.filter((item) => item.status === "Resolved").length,
        averageMinutes: null,
        departments: [],
      }
    : undefined;
  const metrics = response.data ?? mockTotals;
  return (
    <AdminFrame title={analytics ? "Analytics" : "Review overview"}>
      <div className="ns-panel mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="From date">
          <Input type="date" value={since} onChange={(event) => setSince(event.target.value)} />
        </Field>
        <Field label="Category">
          <Input value={category} onChange={(event) => setCategory(event.target.value)} />
        </Field>
        <Field label="Status">
          <select
            className="ns-select"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {complaintStatuses.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </Field>
        <Field label="Department">
          <select
            className="ns-select"
            value={department}
            disabled={useMockApi}
            onChange={(event) => setDepartment(event.target.value)}
          >
            <option value="">{useMockApi ? "Available in API mode" : "All departments"}</option>
            {departments.data?.map((value) => (
              <option key={value.id} value={value.id}>
                {value.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <ErrorNotice message={response.error?.message ?? ""} />
      {response.isFetching && !metrics && <p role="status">Loading analytics…</p>}
      {metrics && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {Object.entries({
              "Total reports": metrics.total,
              "Pending reports": metrics.pending,
              "Active SOS sessions": metrics.activeSos,
              "Safety incidents": metrics.safety,
              "Civic complaints": metrics.civic,
              Resolved: metrics.resolved,
              "Average response (minutes)": metrics.averageMinutes,
            }).map(([label, value]) => (
              <div className="ns-panel" key={label}>
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-1 text-2xl font-bold">{value ?? "—"}</p>
              </div>
            ))}
          </div>
          <section className="ns-panel mt-4">
            <h2 className="font-bold">Reports by department</h2>
            {metrics.departments.length ? (
              <div className="mt-3 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.departments}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="var(--primary)" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No department data for this view.
              </p>
            )}
          </section>
        </>
      )}
    </AdminFrame>
  );
}

export function Queue({ kind }: { kind: ReportKind }) {
  const { reports } = useApp();
  const response = useAdminQuery<IncidentReport[]>("/reports");
  const [filter, setFilter] = useState("");
  const source = useMockApi ? reports : response.data;
  const rows = source?.filter(
    (item) =>
      item.kind === kind &&
      (item.id + " " + item.title + " " + item.status)
        .toLowerCase()
        .includes(filter.trim().toLowerCase()),
  );
  return (
    <AdminFrame title={kind === "civic" ? "Civic complaints" : "Safety incidents"}>
      <div className="mb-4 max-w-sm">
        <Field label="Filter queue">
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Reference, title or status"
          />
        </Field>
      </div>
      <ErrorNotice message={response.error?.message ?? ""} />
      {response.isFetching && !rows && <p role="status">Loading reports…</p>}
      <div className="grid gap-3">
        {rows?.map((item) => (
          <Link
            className="ns-panel block hover:border-primary"
            key={item.id}
            to={kind === "civic" ? "/admin/civic/$id" : "/admin/incidents/$id"}
            params={{ id: item.id }}
          >
            <p className="text-xs font-semibold text-primary">
              {item.id} · {item.status}
            </p>
            <h2 className="mt-1 font-bold">{item.title}</h2>
            <p className="text-sm text-muted-foreground">
              {item.priority} priority · {item.category}
            </p>
          </Link>
        ))}
      </div>
      {rows?.length === 0 && <p className="ns-panel text-sm">No reports match.</p>}
    </AdminFrame>
  );
}

export function Review({ id, kind }: { id: string; kind: ReportKind }) {
  const { reports, updateReportStatus } = useApp();
  const response = useAdminQuery<ReviewDetail>("/reports/" + id);
  const departments = useAdminQuery<Department[]>("/departments");
  const reviewers = useAdminQuery<Department[]>("/reviewers");
  const action = useAction();
  const [status, setStatus] = useState("");
  const [priority, setPriority] = useState("");
  const [reason, setReason] = useState("");
  const [assignmentReason, setAssignmentReason] = useState("");
  const [department, setDepartment] = useState("");
  const [assignee, setAssignee] = useState("");
  const [note, setNote] = useState("");
  const report: ReviewDetail | undefined = useMockApi
    ? reports.find((item) => item.id === id)
    : response.data;
  const base = "/admin/reports/" + id;
  return (
    <AdminFrame title={report?.kind === kind ? report.title : "Report review"}>
      <ErrorNotice message={response.error?.message ?? action.error} />
      {response.isFetching && !report && <p role="status">Loading report…</p>}
      {report?.kind === kind && (
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <div className="grid gap-4">
            <section className="ns-panel">
              <p className="text-sm font-semibold text-primary">
                {report.id} · {report.status}
              </p>
              <p className="my-2 whitespace-pre-wrap text-sm">{report.description}</p>
              <p className="text-sm text-muted-foreground">
                {report.category} · {report.location}
                {report.confidential ? " · Confidential" : ""}
              </p>
              <p className="text-sm text-muted-foreground">
                {report.priority} priority · {report.department || "Unassigned"}
                {report.assignedTo && " · " + report.assignedTo}
              </p>
            </section>
            <section className="ns-panel grid gap-3">
              <h2 className="font-bold">Citizen-visible timeline</h2>
              {report.timeline.map((item, index) => (
                <div key={index} className="border-l-2 border-primary/25 pl-3 text-sm">
                  <strong>{item.status}</strong>
                  <p>{item.note}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(item.at)} · {item.author}
                  </p>
                </div>
              ))}
            </section>
            <section className="ns-panel grid gap-2">
              <h2 className="font-bold">Evidence</h2>
              {report.attachments.map((item) => (
                <div key={item.id}>
                  <p className="text-sm">{item.name}</p>
                  <EvidencePreview item={item} />
                </div>
              ))}
              {!report.attachments.length && (
                <p className="text-sm text-muted-foreground">No attachments.</p>
              )}
            </section>
          </div>
          <div className="grid gap-4">
            <form
              className="ns-panel grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void action
                  .run(() =>
                    useMockApi
                      ? updateReportStatus(id, (status || report.status) as ComplaintStatus, reason)
                      : apiRequest(
                          base + "/status",
                          json("POST", {
                            status: status || report.status,
                            reason,
                            ...(priority ? { priority } : {}),
                          }),
                        ),
                  )
                  .then((ok) => {
                    if (ok) setReason("");
                  });
              }}
            >
              <h2 className="font-bold">Update status</h2>
              <Field label="New status">
                <select
                  className="ns-select"
                  value={status || report.status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  {complaintStatuses.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </Field>
              {!useMockApi && (
                <Field label="Priority">
                  <select
                    className="ns-select"
                    value={priority}
                    onChange={(event) => setPriority(event.target.value)}
                  >
                    <option value="">Keep {report.priority}</option>
                    {["Low", "Medium", "High", "Critical"].map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Citizen-visible reason">
                <Textarea
                  required
                  maxLength={2000}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
              <Button disabled={action.busy}>Update status</Button>
            </form>
            {useMockApi ? (
              <p className="ns-panel text-sm text-muted-foreground">
                Assignment and internal notes require API mode.
              </p>
            ) : (
              <>
                <form
                  className="ns-panel grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void action
                      .run(() =>
                        apiRequest(
                          base + "/assign",
                          json("POST", {
                            departmentId: department || null,
                            assigneeId: assignee || null,
                            reason: assignmentReason,
                          }),
                        ),
                      )
                      .then((ok) => {
                        if (ok) setAssignmentReason("");
                      });
                  }}
                >
                  <h2 className="font-bold">Assign report</h2>
                  <Field label="Department">
                    <select
                      className="ns-select"
                      value={department}
                      onChange={(event) => setDepartment(event.target.value)}
                    >
                      <option value="">Keep department</option>
                      {departments.data?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Assignee">
                    <select
                      className="ns-select"
                      value={assignee}
                      onChange={(event) => setAssignee(event.target.value)}
                    >
                      <option value="">Keep assignee</option>
                      {reviewers.data?.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Assignment reason">
                    <Textarea
                      required
                      maxLength={2000}
                      value={assignmentReason}
                      onChange={(event) => setAssignmentReason(event.target.value)}
                    />
                  </Field>
                  <Button disabled={action.busy || (!department && !assignee)}>Assign</Button>
                </form>
                <form
                  className="ns-panel grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void action
                      .run(() => apiRequest(base + "/notes", json("POST", { note })))
                      .then((ok) => {
                        if (ok) setNote("");
                      });
                  }}
                >
                  <h2 className="font-bold">Internal notes</h2>
                  {report.notes?.map((item) => (
                    <p key={item.id} className="text-sm">
                      {item.note}
                    </p>
                  ))}
                  <Field label="Reviewer-only note">
                    <Textarea
                      required
                      maxLength={2000}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </Field>
                  <Button disabled={action.busy}>Save note</Button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </AdminFrame>
  );
}

export function AdminSos() {
  const { activeSos, account } = useApp();
  const data = useAdminQuery<SOSAlert[]>("/sos", account?.role === "administrator");
  const action = useAction();
  const items = useMockApi ? (activeSos ? [activeSos] : []) : data.data;
  return (
    <AdminFrame title="SOS monitor" administrator>
      <ErrorNotice message={data.error?.message ?? action.error} />
      <div className="grid gap-3">
        {items?.map((item) => (
          <article className="ns-panel" key={item.id}>
            <h2 className="font-bold">{item.id}</h2>
            <p className="text-sm">
              {item.status} · Delivery {item.deliveryStatus}
            </p>
            <p className="text-xs text-muted-foreground">Started {formatDate(item.startedAt)}</p>
            {item.status === "active" && !useMockApi && (
              <Button
                className="mt-2"
                disabled={action.busy}
                onClick={() =>
                  void action.run(() =>
                    apiRequest("/sos/" + item.id + "/acknowledge", json("POST")),
                  )
                }
              >
                Acknowledge session
              </Button>
            )}
          </article>
        ))}
        {items?.length === 0 && <p className="ns-panel text-sm">No SOS sessions recorded.</p>}
      </div>
    </AdminFrame>
  );
}

export function AdminEvidence() {
  const { reports } = useApp();
  const data = useAdminQuery<EvidenceItem[]>("/evidence");
  const items = useMockApi ? reports.flatMap((item) => item.attachments) : data.data;
  return (
    <AdminFrame title="Report evidence">
      <ErrorNotice message={data.error?.message ?? ""} />
      <div className="grid gap-3 md:grid-cols-2">
        {items?.map((item) => (
          <article className="ns-panel" key={item.id}>
            <h2 className="break-all font-bold">{item.name}</h2>
            <p className="text-xs text-muted-foreground">{item.associatedReportId}</p>
            <EvidencePreview item={item} />
          </article>
        ))}
        {items?.length === 0 && (
          <p className="ns-panel text-sm">No evidence available in your scope.</p>
        )}
      </div>
    </AdminFrame>
  );
}

export function Departments() {
  const data = useAdminQuery<Department[]>("/departments");
  const { account } = useApp();
  const action = useAction();
  const [name, setName] = useState("");
  return (
    <AdminFrame title="Departments">
      <ErrorNotice message={data.error?.message ?? action.error} />
      {useMockApi ? (
        <p className="ns-panel text-sm">Department management requires API mode.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="ns-panel grid gap-2">
            {data.data?.map((item) => (
              <p key={item.id}>{item.name}</p>
            ))}
            {data.data?.length === 0 && <p>No departments configured.</p>}
          </section>
          {account?.role === "administrator" && (
            <form
              className="ns-panel grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                void action
                  .run(() => apiRequest("/admin/departments", json("POST", { name })))
                  .then((ok) => {
                    if (ok) setName("");
                  });
              }}
            >
              <Field label="Department name">
                <Input
                  required
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </Field>
              <Button disabled={action.busy}>Create department</Button>
            </form>
          )}
        </div>
      )}
    </AdminFrame>
  );
}

export function AuditLogs() {
  const { account } = useApp();
  const data = useAdminQuery<{ id: string; action: string; at: string; target: string }[]>(
    "/audit-logs",
    account?.role === "administrator",
  );
  return (
    <AdminFrame title="Audit log" administrator>
      <ErrorNotice message={data.error?.message ?? ""} />
      {useMockApi ? (
        <p className="ns-panel text-sm">Audit logging requires API mode.</p>
      ) : (
        <div className="grid gap-2">
          {data.data?.map((item) => (
            <div className="ns-panel flex flex-wrap justify-between gap-2 text-sm" key={item.id}>
              <strong>{item.action}</strong>
              <span>{item.target}</span>
              <span>{formatDate(item.at)}</span>
            </div>
          ))}
          {data.data?.length === 0 && <p className="ns-panel text-sm">No entries recorded.</p>}
        </div>
      )}
    </AdminFrame>
  );
}

export function AdminSettings() {
  const { account, theme, setTheme, signOut, preferenceError } = useApp();
  const navigate = useNavigate();
  const action = useAction();
  return (
    <AdminFrame title="Reviewer settings">
      <section className="ns-panel grid max-w-sm gap-4">
        <p className="text-sm">{account?.email}</p>
        <Field label="Appearance">
          <select
            className="ns-select"
            value={theme}
            onChange={(event) => setTheme(event.target.value === "dark" ? "dark" : "light")}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </Field>
        <ErrorNotice message={action.error || preferenceError} />
        <Button
          disabled={action.busy}
          variant="outline"
          onClick={() =>
            void action.run(signOut).then((ok) => {
              if (ok) void navigate({ to: "/admin/login" });
            })
          }
        >
          Sign out
        </Button>
      </section>
    </AdminFrame>
  );
}
