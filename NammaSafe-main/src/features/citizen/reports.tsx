import { Link, useNavigate } from "@tanstack/react-router";
import { AudioLines, Building2, FileWarning } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApp } from "@/context/app-context";
import { civicCategories, complaintStatuses, incidentCategories } from "@/lib/safety-constants";
import type { CreateReportInput, Priority, ReportKind } from "@/types";
import { ErrorNotice, Field, formatDate, LinkCard, Screen } from "./shared";

export function ReportHub() {
  return (
    <Screen
      active="report"
      title="Make a report"
      subtitle="Choose how you want to tell us what happened."
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <LinkCard
          to="/report/voice"
          icon={AudioLines}
          title="Voice report"
          detail="Record audio and review the written report"
        />
        <LinkCard
          to="/report/incident"
          icon={FileWarning}
          title="Safety incident"
          detail="Describe a personal safety concern"
        />
        <LinkCard
          to="/report/civic"
          icon={Building2}
          title="Civic complaint"
          detail="Flag a public infrastructure issue"
        />
      </div>
      <Button asChild variant="outline" className="mt-5">
        <Link to="/reports">My reports</Link>
      </Button>
    </Screen>
  );
}

export function ReportForm({
  kind,
  initial,
}: {
  kind: ReportKind;
  initial?: Partial<CreateReportInput>;
}) {
  const { createReport, online } = useApp();
  const navigate = useNavigate();
  const civic = kind === "civic";
  const [input, setInput] = useState<CreateReportInput>({
    kind,
    title: "",
    category: "",
    description: "",
    priority: "Medium",
    location: "",
    confidential: !civic,
    ...initial,
  });
  const [review, setReview] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(fields: Partial<CreateReportInput>) {
    setInput((current) => ({ ...current, ...fields }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!review) {
      if (![input.title, input.description, input.location].every((value) => value.trim())) {
        setError("Enter a title, description and location.");
        return;
      }
      setReview(true);
      return;
    }
    if (!consent || !online || busy) return;
    setBusy(true);
    try {
      const report = await createReport(input);
      await navigate({ to: "/reports/$id", params: { id: report.id } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The report could not be submitted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ns-panel ns-form max-w-2xl" onSubmit={submit}>
      <div className="ns-form-step" aria-label="Report progress">
        <span aria-current={!review ? "step" : undefined}>Details</span>
        <i aria-hidden="true" />
        <span aria-current={review ? "step" : undefined}>Review</span>
      </div>
      <h2 className="text-lg font-bold">{review ? "Review your report" : "Report details"}</h2>
      {review ? (
        <>
          <dl className="grid gap-3 text-sm">
            {Object.entries({
              Category: input.category,
              Title: input.title,
              Description: input.description,
              Location: input.location,
              Landmark: input.landmark,
              "Incident date and time": input.occurredAt,
              Priority: input.priority,
              Department: input.department,
              Visibility: input.confidential ? "Confidential" : undefined,
              Attachments: input.files?.map((file) => file.name).join(", "),
            })
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="font-semibold">{label}</dt>
                  <dd className="wrap-break-word text-muted-foreground">{value}</dd>
                </div>
              ))}
          </dl>
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />{" "}
            I consent to submitting these details and attachments for review in NammaSafe.
          </label>
        </>
      ) : (
        <>
          <Field label="Category">
            <select
              className="ns-select"
              value={input.category}
              required
              onChange={(event) => update({ category: event.target.value })}
            >
              <option value="">Choose category</option>
              {(civic ? civicCategories : incidentCategories).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          <Field label="Title">
            <Input
              required
              maxLength={160}
              value={input.title}
              onChange={(event) => update({ title: event.target.value })}
            />
          </Field>
          <Field label="Description">
            <Textarea
              required
              minLength={5}
              maxLength={5000}
              rows={5}
              value={input.description}
              onChange={(event) => update({ description: event.target.value })}
            />
          </Field>
          {!civic && (
            <Field label="Incident date and time (optional)">
              <Input
                type="datetime-local"
                value={input.occurredAt ?? ""}
                onChange={(event) => update({ occurredAt: event.target.value })}
              />
            </Field>
          )}
          <Field label="Location">
            <Input
              required
              maxLength={200}
              value={input.location}
              onChange={(event) => update({ location: event.target.value })}
            />
          </Field>
          <Field label="Landmark (optional)">
            <Input
              maxLength={200}
              value={input.landmark ?? ""}
              onChange={(event) => update({ landmark: event.target.value })}
            />
          </Field>
          <Field label={civic ? "Priority" : "Urgency"}>
            <select
              className="ns-select"
              value={input.priority}
              onChange={(event) => update({ priority: event.target.value as Priority })}
            >
              {["Low", "Medium", "High", "Critical"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </Field>
          {civic ? (
            <Field label="Suggested department (optional)">
              <select
                className="ns-select"
                value={input.department ?? ""}
                onChange={(event) => update({ department: event.target.value })}
              >
                <option value="">Choose department</option>
                {[
                  "Road maintenance",
                  "Street lighting",
                  "Sanitation",
                  "Municipal public services",
                ].map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </Field>
          ) : (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={input.confidential}
                onChange={(event) => update({ confidential: event.target.checked })}
              />{" "}
              Mark confidential
            </label>
          )}
          <Field label={civic ? "Photos (optional)" : "Evidence files (optional)"}>
            <Input
              type="file"
              multiple
              accept={civic ? "image/*" : "image/*,audio/*,video/*,.pdf,.txt"}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                update({ files: [...(input.files ?? []), ...files] });
                event.target.value = "";
              }}
            />
          </Field>
          {!!input.files?.length && (
            <ul className="grid gap-1 text-xs">
              {input.files.map((file, index) => (
                <li
                  key={file.name + "-" + index}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{file.name}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      update({
                        files: input.files?.filter((_, position) => position !== index) ?? [],
                      })
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <ErrorNotice message={error} />
      {!online && (
        <p role="status" className="text-sm text-muted-foreground">
          Reconnect before submitting.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {review && (
          <Button type="button" variant="outline" disabled={busy} onClick={() => setReview(false)}>
            Edit details
          </Button>
        )}
        <Button type="submit" disabled={busy || (review && (!online || !consent))}>
          {busy ? "Submitting…" : review ? "Submit report" : "Review report"}
        </Button>
      </div>
    </form>
  );
}

export function ReportPage({ kind }: { kind: ReportKind }) {
  return (
    <Screen active="report" title={kind === "civic" ? "Civic complaint" : "Safety incident"}>
      <ReportForm kind={kind} />
    </Screen>
  );
}

export function Reports() {
  const { reports } = useApp();
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const visible = reports.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      (!status || item.status === status) &&
      (item.title + " " + item.id).toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <Screen active="report" title="My reports">
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Search reports">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Title or reference"
          />
        </Field>
        <Field label="Report type">
          <select
            className="ns-select"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            <option value="">All types</option>
            <option value="safety">Safety</option>
            <option value="civic">Civic</option>
          </select>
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
      </div>
      <div className="grid gap-3">
        {visible.map((item) => (
          <Link
            key={item.id}
            className="ns-panel ns-report-list-card hover:border-primary"
            to="/reports/$id"
            params={{ id: item.id }}
          >
            <span className="text-xs font-semibold text-primary">
              {item.id} · {item.status}
            </span>
            <h2 className="mt-1 font-bold">{item.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {item.category} · {formatDate(item.submittedAt)}
            </p>
          </Link>
        ))}
        {visible.length === 0 && (
          <p className="ns-panel text-sm text-muted-foreground">No reports match these filters.</p>
        )}
      </div>
    </Screen>
  );
}

export function ReportDetail({ id }: { id: string }) {
  const { reports, addReportInformation } = useApp();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const report = reports.find((item) => item.id === id);
  return (
    <Screen active="report" title={report?.title ?? "Report unavailable"}>
      <Button asChild variant="outline" className="mb-4">
        <Link to="/reports">My reports</Link>
      </Button>
      {report && (
        <>
          <section className="ns-panel">
            <p className="text-sm font-semibold text-primary">
              {report.id} · {report.status}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm">{report.description}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {report.location} · {report.priority} priority
            </p>
            {report.attachments.length > 0 && (
              <Link className="mt-3 block text-sm text-primary" to="/evidence">
                {report.attachments.length} attachment(s) in Evidence Vault
              </Link>
            )}
          </section>
          <section className="ns-panel mt-4">
            <h2 className="font-bold">Tracking timeline</h2>
            <ol className="mt-4 ml-2 grid gap-4 border-l border-primary/30 pl-4">
              {report.timeline.map((entry, index) => (
                <li
                  key={index}
                  className="relative before:absolute before:top-1.5 before:-left-[21px] before:size-2 before:rounded-full before:bg-primary"
                >
                  <strong className="text-sm">{entry.status}</strong>
                  <p className="text-sm">{entry.note}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(entry.at)} · {entry.author}
                  </p>
                </li>
              ))}
            </ol>
          </section>
          <form
            className="ns-panel mt-4 grid gap-3"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!note.trim() || busy) return;
              setBusy(true);
              setError("");
              try {
                await addReportInformation(id, note.trim());
                setNote("");
              } catch (cause) {
                setError(cause instanceof Error ? cause.message : "Could not add information.");
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field label="Additional information">
              <Textarea
                required
                maxLength={2000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <ErrorNotice message={error} />
            <Button className="w-fit" disabled={busy}>
              Add information
            </Button>
          </form>
        </>
      )}
    </Screen>
  );
}
