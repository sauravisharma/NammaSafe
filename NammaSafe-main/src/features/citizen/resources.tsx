import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, FileText, Star, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/app-context";
import type { EmergencyContact, EvidenceItem } from "@/types";
import { CityMap } from "./city-map";
import { ErrorNotice, Field, formatDate, Screen } from "./shared";

const blank = { name: "", phone: "", relationship: "" };

export function Contacts() {
  const { contacts, addContact, editContact, removeContact, setPrimaryContact, verifyContact } =
    useApp();
  const [input, setInput] = useState(blank);
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function action(work: () => Promise<void> | void) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the contact.");
    } finally {
      setBusy(false);
    }
  }
  function edit(contact: EmergencyContact) {
    setEditing(contact.id);
    setInput({ name: contact.name, phone: contact.phone, relationship: contact.relationship });
  }

  return (
    <Screen
      active="profile"
      title="Trusted contacts"
      subtitle="Choose who can be included in a demonstration SOS session."
    >
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="grid gap-3">
          {contacts.map((contact) => (
            <article key={contact.id} className="ns-panel ns-contact-card">
              <span className="ns-icon-button" aria-hidden="true">
                <UserRound size={18} />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-bold">{contact.name}</h2>
                  {contact.primary && (
                    <Star size={15} className="text-primary" aria-label="Primary contact" />
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {contact.relationship} · {contact.phone}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {contact.verified ? "Demo verification recorded" : "Unverified"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={busy} onClick={() => edit(contact)}>
                    Edit
                  </Button>
                  {!contact.primary && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void action(() => setPrimaryContact(contact.id))}
                    >
                      Make primary
                    </Button>
                  )}
                  {!contact.verified && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void action(() => verifyContact(contact.id))}
                    >
                      Verify in demo
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm("Remove this contact?"))
                        void action(() => removeContact(contact.id));
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </article>
          ))}
          {contacts.length === 0 && (
            <p className="ns-panel text-sm text-muted-foreground">
              You have no trusted contacts yet.
            </p>
          )}
        </div>
        <form
          className="ns-panel grid gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void action(async () => {
              if (
                !input.name.trim() ||
                !input.relationship.trim() ||
                !/^\+?[0-9]{8,15}$/.test(input.phone.replace(/[\s()-]/g, ""))
              )
                throw new Error("Enter a name, relationship and valid phone number.");
              if (editing) await editContact(editing, input);
              else await addContact(input);
              setEditing("");
              setInput(blank);
            });
          }}
        >
          <h2 className="font-bold">{editing ? "Edit contact" : "Add contact"}</h2>
          <Field label="Name">
            <Input
              required
              maxLength={100}
              value={input.name}
              onChange={(event) => setInput({ ...input, name: event.target.value })}
            />
          </Field>
          <Field label="Phone number">
            <Input
              type="tel"
              required
              maxLength={24}
              value={input.phone}
              onChange={(event) => setInput({ ...input, phone: event.target.value })}
            />
          </Field>
          <Field label="Relationship">
            <Input
              required
              maxLength={60}
              value={input.relationship}
              onChange={(event) => setInput({ ...input, relationship: event.target.value })}
            />
          </Field>
          <ErrorNotice message={error} />
          <div className="flex gap-2">
            <Button disabled={busy}>{editing ? "Save changes" : "Add contact"}</Button>
            {editing && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditing("");
                  setInput(blank);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        </form>
      </div>
    </Screen>
  );
}

export function EvidencePreview({ item }: { item: EvidenceItem }) {
  const { readEvidence } = useApp();
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    let current = true;
    let objectUrl = "";
    const controller = new AbortController();
    void readEvidence(item, controller.signal)
      .then((blob) => {
        if (!current) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (current) setError("This attachment could not be opened.");
      });
    return () => {
      current = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item, open, readEvidence]);
  return (
    <div className="mt-2 grid gap-2">
      <Button
        size="sm"
        variant="outline"
        className="w-fit"
        onClick={() => {
          setOpen(!open);
          setUrl("");
          setError("");
        }}
      >
        {open ? "Close preview" : "Open attachment"}
      </Button>
      {open && !url && !error && (
        <p role="status" className="text-xs">
          Loading attachment…
        </p>
      )}
      <ErrorNotice message={error} />
      {open && url && item.type.startsWith("image/") && (
        <img className="max-h-64 rounded-lg object-contain" src={url} alt={item.name} />
      )}
      {open && url && item.type.startsWith("audio/") && (
        <audio controls src={url} aria-label={item.name} />
      )}
      {open && url && item.type.startsWith("video/") && (
        <video className="max-h-64" controls src={url} aria-label={item.name} />
      )}
      {open && url && (
        <a className="w-fit text-sm font-semibold text-primary" href={url} download={item.name}>
          Download
        </a>
      )}
    </div>
  );
}

export function Evidence() {
  const { evidence, reports, addEvidence, removeEvidence, associateEvidence, online } = useApp();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function action(work: () => Promise<void> | void) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The evidence operation failed.");
    } finally {
      setBusy(false);
    }
  }
  const visible = evidence.filter(
    (item) =>
      item.name.toLowerCase().includes(search.toLowerCase()) &&
      (!filter || item.type.startsWith(filter)),
  );
  return (
    <Screen
      active="profile"
      title="Evidence Vault"
      subtitle="View and manage images, recordings, videos and documents."
    >
      <div className="ns-panel mb-4 grid gap-3 sm:grid-cols-3">
        <Field label="Upload evidence">
          <Input
            type="file"
            disabled={busy || !online}
            multiple
            accept="image/*,audio/*,video/*,.pdf,.txt"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length) void action(() => addEvidence(files));
            }}
          />
        </Field>
        <Field label="Search files">
          <Input value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <Field label="File type">
          <select
            className="ns-select"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All files</option>
            <option value="image/">Images</option>
            <option value="audio/">Audio</option>
            <option value="video/">Videos</option>
            <option value="application/">Documents (PDF)</option>
            <option value="text/">Text documents</option>
          </select>
        </Field>
      </div>
      <ErrorNotice message={error} />
      {busy && (
        <p role="status" className="mb-3 text-sm">
          Updating the vault…
        </p>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {visible.map((item) => (
          <article key={item.id} className="ns-panel ns-file-card">
            <h2 className="flex items-start gap-2 break-all font-bold">
              <FileText size={19} className="shrink-0 text-primary" />
              {item.name}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {Math.ceil(item.size / 1024)} KB · {formatDate(item.addedAt)}
            </p>
            <EvidencePreview item={item} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Field label="Associated report">
                <select
                  className="ns-select"
                  value={item.associatedReportId ?? ""}
                  disabled={busy}
                  onChange={(event) =>
                    void action(() => associateEvidence(item.id, event.target.value))
                  }
                >
                  <option value="">Unassociated</option>
                  {reports.map((report) => (
                    <option key={report.id} value={report.id}>
                      {report.id}
                    </option>
                  ))}
                </select>
              </Field>
              <Button
                title="Delete evidence"
                aria-label={"Delete " + item.name}
                size="icon"
                variant="ghost"
                className="self-end"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Delete this evidence file?"))
                    void action(() => removeEvidence(item.id));
                }}
              >
                <Trash2 />
              </Button>
            </div>
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <p className="ns-panel text-sm text-muted-foreground">No evidence files match this view.</p>
      )}
    </Screen>
  );
}

export function Notifications() {
  const { notifications, privatePreviews, markNotificationRead, markAllNotificationsRead } =
    useApp();
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  function action(work: () => void | Promise<void>) {
    setError("");
    void Promise.resolve()
      .then(work)
      .catch(() => setError("Could not update notification status."));
  }
  const available = notifications.filter((item) => !filter || item.category === filter);
  return (
    <Screen active="profile" title="Notifications">
      <div className="ns-panel ns-inbox-toolbar">
        <Field label="Category">
          <select
            className="ns-select"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">All updates</option>
            {Array.from(new Set(notifications.map((item) => item.category)))
              .sort()
              .map((category) => (
                <option key={category}>{category}</option>
              ))}
          </select>
        </Field>
        <Button variant="outline" onClick={() => action(markAllNotificationsRead)}>
          Mark all as read
        </Button>
      </div>
      <ErrorNotice message={error} />
      <div className="ns-inbox">
        {available.map((item) => (
          <article
            className={"ns-inbox-item " + (item.read ? "" : "ns-inbox-unread")}
            key={item.id}
          >
            <span className="ns-icon-button ns-inbox-icon" aria-hidden="true">
              <Bell size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {item.category} · {formatDate(item.createdAt)}
              </p>
              <h2 className="mt-1 font-bold">
                {privatePreviews && item.sensitive ? "Private update" : item.title}
              </h2>
              {(!privatePreviews || !item.sensitive) && (
                <p className="text-sm text-muted-foreground">{item.detail}</p>
              )}
            </div>
            {!item.read && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => action(() => markNotificationRead(item.id))}
              >
                Mark as read
              </Button>
            )}
          </article>
        ))}
      </div>
      {!available.length && (
        <div className="ns-panel flex items-center gap-3 text-sm text-muted-foreground">
          <Bell size={17} /> No notifications in this category.
        </div>
      )}
    </Screen>
  );
}

export function MapPage() {
  return (
    <Screen active="map" title="Safety map" allowGuest>
      <CityMap />
      <Link className="ns-text-link mt-2" to="/safety-network">
        Safety network
      </Link>
    </Screen>
  );
}
