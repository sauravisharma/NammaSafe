import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Copy, MapPin, Phone, Radio, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/app-context";
import { apiRequest, useMockApi } from "@/services/api";
import {
  getLocation,
  locationAvailable,
  watchLocation,
  type PlatformPosition,
} from "@/services/location-platform";
import { confirmNativeAction } from "@/services/native-feedback";
import { SosLocation } from "./sos-location";
import { ErrorNotice, Field, Screen } from "./shared";

type Coordinates = { latitude: number; longitude: number; accuracy: number; capturedAt: string };
type Share = { id: string; token: string; expiresAt: string };

function coordinates(position: PlatformPosition): Coordinates {
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracy: position.coords.accuracy,
    capturedAt: new Date(position.timestamp).toISOString(),
  };
}

export function Sos() {
  const { activeSos, contacts, online, startSos } = useApp();
  const navigate = useNavigate();
  const hold = useRef<number>(null);
  const [countdown, setCountdown] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [location, setLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef("");
  const canStart =
    online &&
    !busy &&
    !countdown &&
    activeSos?.status !== "active" &&
    activeSos?.status !== "acknowledged";

  useEffect(
    () => () => {
      if (hold.current !== null) window.clearTimeout(hold.current);
    },
    [],
  );

  useEffect(() => {
    if (countdown < 2) return;
    const timer = window.setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  function cancelHold() {
    if (hold.current !== null) window.clearTimeout(hold.current);
    hold.current = null;
  }

  function beginHold() {
    if (!canStart || hold.current !== null) return;
    hold.current = window.setTimeout(() => {
      hold.current = null;
      setCountdown(4);
    }, 850);
  }

  async function activate() {
    if (!online || busy || countdown !== 1) return;
    setBusy(true);
    setError("");
    setCountdown(0);
    requestId.current ||= crypto.randomUUID();
    try {
      const position =
        location && locationAvailable()
          ? await getLocation({ timeout: 7000 }).then(coordinates, () => undefined)
          : undefined;
      await startSos(selected, position, requestId.current);
      requestId.current = "";
      confirmNativeAction();
      await navigate({ to: "/sos/active" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "SOS activation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen active="sos" title="Emergency SOS">
      <div className="ns-sos-layout">
        <div className="ns-panel flex flex-wrap items-center justify-between gap-2">
          <p className="ns-disclosure max-w-47">
            In-app SOS delivery is simulated. No emergency service is contacted.
          </p>
          <a className="ns-dial-link" href="tel:112" aria-label="Open emergency dialer · 112">
            <Phone size={15} /> Call 112
          </a>
        </div>
        <Button asChild variant="outline">
          <Link to="/sos/gesture">GestureSOS</Link>
        </Button>
        {activeSos?.status === "active" || activeSos?.status === "acknowledged" ? (
          <Button asChild>
            <Link to="/sos/active">View active SOS</Link>
          </Button>
        ) : (
          <>
            {countdown > 0 ? (
              <div className="ns-sos-stage ns-panel">
                <Radio className="text-destructive" size={39} />
                <p role="status">
                  {countdown === 1
                    ? "Ready to activate. Confirm the demonstration session."
                    : "Confirmation available in " + (countdown - 1) + " seconds."}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="outline" onClick={() => setCountdown(0)}>
                    Cancel SOS
                  </Button>
                  <Button
                    disabled={countdown !== 1 || !online}
                    variant="destructive"
                    onClick={() => void activate()}
                  >
                    Confirm activation
                  </Button>
                </div>
              </div>
            ) : (
              <div className="ns-sos-stage">
                <button
                  type="button"
                  disabled={!canStart}
                  className="ns-sos-orb ns-sos-large"
                  aria-label={busy ? "Starting session…" : "Hold to start SOS"}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    beginHold();
                  }}
                  onPointerUp={cancelHold}
                  onPointerCancel={cancelHold}
                  onLostPointerCapture={cancelHold}
                  onClick={(event) => {
                    if (event.detail === 0 && canStart) setCountdown(4);
                  }}
                >
                  <Radio size={30} /> SOS
                </button>
                <p>
                  {busy
                    ? "Starting session…"
                    : online
                      ? "Hold to start SOS"
                      : "Reconnect to start an in-app session."}
                </p>
              </div>
            )}
            <fieldset className="ns-panel grid gap-1" disabled={busy || countdown > 0}>
              <legend className="px-1 text-sm font-semibold">Verified demo recipients</legend>
              {contacts
                .filter((contact) => contact.verified)
                .map((contact) => (
                  <label className="ns-sos-recipient text-sm" key={contact.id}>
                    <input
                      type="checkbox"
                      checked={selected.includes(contact.id)}
                      onChange={(event) =>
                        setSelected((ids) =>
                          event.target.checked
                            ? [...ids, contact.id]
                            : ids.filter((id) => id !== contact.id),
                        )
                      }
                    />
                    {contact.name}
                  </label>
                ))}
              {!contacts.some((contact) => contact.verified) && (
                <p className="text-sm text-muted-foreground">No verified demo contacts.</p>
              )}
              <Link className="ns-text-link px-2" to="/contacts">
                Manage trusted contacts
              </Link>
              <label className="ns-sos-recipient border-t border-border text-sm">
                <input
                  type="checkbox"
                  checked={location}
                  onChange={(event) => setLocation(event.target.checked)}
                />
                Include my current location if permission is granted
              </label>
            </fieldset>
          </>
        )}
        <ErrorNotice message={error} />
      </div>
    </Screen>
  );
}

export function ActiveSos() {
  const { activeSos, endSos, online } = useApp();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed =
    activeSos && now
      ? Math.max(
          0,
          Math.floor(
            ((activeSos.endedAt ? new Date(activeSos.endedAt).getTime() : now) -
              new Date(activeSos.startedAt).getTime()) /
              1000,
          ),
        )
      : 0;
  return (
    <Screen active="sos" title="SOS session">
      <section className="ns-panel ns-sos-layout">
        {activeSos ? (
          <>
            <p className="ns-disclosure">{activeSos.id}</p>
            <h2 className="text-xl font-bold">
              {(activeSos.status === "active" || activeSos.status === "acknowledged") && (
                <span className="ns-active-dot" aria-hidden="true" />
              )}
              {activeSos.status === "ended"
                ? "Session ended"
                : activeSos.status === "acknowledged"
                  ? "Session acknowledged"
                  : "Session active"}
            </h2>
            <p className="text-sm">
              Delivery status: {activeSos.deliveryStatus}. Included contacts:{" "}
              {activeSos.recipients.join(", ") || "None"}.
            </p>
            <p className="ns-active-duration" aria-label="Session duration">
              {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
            </p>
            <p className="text-sm text-muted-foreground">{activeSos.location}</p>
            <a href="tel:112" className="ns-dial-link w-fit">
              <Phone size={15} /> Call 112
            </a>
            {activeSos.status !== "ended" && activeSos.gesture ? (
              <Button asChild variant="outline" className="w-fit">
                <Link to="/sos/gesture">Open GestureSOS location sharing</Link>
              </Button>
            ) : (
              !useMockApi &&
              activeSos.status !== "ended" && <SosLocation id={activeSos.id} online={online} />
            )}
            {activeSos.status !== "ended" && (
              <Button
                className="w-fit"
                variant="destructive"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await endSos();
                  } catch (cause) {
                    setError(cause instanceof Error ? cause.message : "Could not end the session.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                End session
              </Button>
            )}
          </>
        ) : (
          <p>No SOS session found.</p>
        )}
        <ErrorNotice message={error} />
        <Button asChild variant="outline" className="w-fit">
          <Link to="/sos">SOS controls</Link>
        </Button>
      </section>
    </Screen>
  );
}

export function LocationShare() {
  const { contacts, online } = useApp();
  const [recipient, setRecipient] = useState("");
  const [duration, setDuration] = useState("15");
  const [consent, setConsent] = useState(false);
  const [share, setShare] = useState<Share | null>(null);
  const [others, setOthers] = useState<Array<Pick<Share, "id" | "expiresAt">>>([]);
  useEffect(() => {
    if (useMockApi || !online) return;
    const controller = new AbortController();
    void apiRequest<Array<Pick<Share, "id" | "expiresAt">>>("/location-shares", {
      signal: controller.signal,
    })
      .then(setOthers)
      .catch(() => undefined);
    return () => controller.abort();
  }, [online, share]);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!share || !locationAvailable()) return;
    let live = true;
    let previous = 0;
    const stop = watchLocation(
      (position) => {
        if (!live || Date.now() >= Date.parse(share.expiresAt) || Date.now() - previous < 8000)
          return;
        previous = Date.now();
        void apiRequest("/location-shares/" + share.id + "/location", {
          method: "POST",
          body: JSON.stringify(coordinates(position)),
        })
          .then(() => {
            if (live) setMessage("Location updated. Keep this screen open to continue sharing.");
          })
          .catch(() => {
            if (live) setError("The latest location could not be uploaded.");
          });
      },
      () => {
        if (live) setError("Location permission was denied or location is unavailable.");
      },
    );
    const timer = window.setTimeout(
      () => {
        setShare(null);
        setUrl("");
        setMessage("The sharing link expired.");
      },
      Math.max(0, Date.parse(share.expiresAt) - Date.now()),
    );
    return () => {
      live = false;
      stop();
      window.clearTimeout(timer);
    };
  }, [share]);

  return (
    <Screen
      active="profile"
      title="Share location"
      subtitle="A link can reveal your most recent foreground location until it expires or you stop sharing."
    >
      <form
        className="ns-panel ns-form ns-share-layout"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!online || useMockApi || !consent || busy) return;
          setBusy(true);
          setError("");
          setMessage("");
          try {
            if (!locationAvailable()) throw new Error("Location is unavailable on this device.");
            const next = await apiRequest<Share>("/location-shares", {
              method: "POST",
              body: JSON.stringify({ recipient, minutes: Number(duration), consent }),
            });
            setShare(next);
            setUrl(
              new URL(
                "/shared-location#" + encodeURIComponent(next.token),
                import.meta.env["VITE_SHARING_WEB_ORIGIN"] || window.location.origin,
              ).href,
            );
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not start sharing.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="ns-share-heading">
          <span className="ns-icon-button" aria-hidden="true">
            <MapPin size={18} />
          </span>
          <div>
            <h2>{share ? "Sharing link active" : "Create a sharing link"}</h2>
            <p className="ns-disclosure">
              {share
                ? "Expires " + new Date(share.expiresAt).toLocaleTimeString()
                : "You choose the recipient and when the link expires."}
            </p>
          </div>
        </div>
        {useMockApi ? (
          <p className="text-sm">
            Live links require the local API. Geolocation is not requested in mock mode.
          </p>
        ) : (
          <>
            <Field label="Recipient">
              <select
                className="ns-select"
                required
                disabled={!!share}
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
              >
                <option value="">Select a trusted contact</option>
                {contacts.map((contact) => (
                  <option key={contact.id} value={contact.id}>
                    {contact.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Expires after">
              <select
                className="ns-select"
                disabled={!!share}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
              >
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
              </select>
            </Field>
            <label className="flex gap-2 text-sm">
              <input
                type="checkbox"
                checked={consent}
                disabled={!!share}
                onChange={(event) => setConsent(event.target.checked)}
              />{" "}
              I consent to foreground location sharing with anyone holding my link.
            </label>
            {share ? (
              <>
                <Field label="Share link">
                  <input
                    readOnly
                    className="ns-select"
                    value={url}
                    onFocus={(event) => event.target.select()}
                  />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(url);
                      setError("");
                      setMessage("Link copied.");
                    } catch {
                      setError("Could not copy automatically. Select the link to copy it.");
                    }
                  }}
                >
                  <Copy size={16} /> Copy link
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await apiRequest("/location-shares/" + share.id + "/end", { method: "POST" });
                      setShare(null);
                      setUrl("");
                      setMessage("The link was revoked.");
                    } catch (cause) {
                      setError(
                        cause instanceof Error ? cause.message : "Could not revoke the link.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Stop sharing
                </Button>
              </>
            ) : (
              <Button disabled={!online || !consent || busy}>
                <Share2 /> Create link
              </Button>
            )}
          </>
        )}
        <ErrorNotice message={error} />
        {message && (
          <p role="status" className="flex gap-2 text-sm">
            <MapPin size={16} />
            {message}
          </p>
        )}
        <Link to="/contacts" className="ns-text-link">
          Manage trusted contacts
        </Link>
      </form>
      {others.some((item) => item.id !== share?.id) && (
        <section className="ns-panel mt-4 grid max-w-lg gap-3">
          <h2 className="font-bold">Other active links</h2>
          {others
            .filter((item) => item.id !== share?.id)
            .map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>Expires {new Date(item.expiresAt).toLocaleString()}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!online}
                  onClick={async () => {
                    setError("");
                    try {
                      await apiRequest("/location-shares/" + item.id + "/end", { method: "POST" });
                      setOthers((current) => current.filter((entry) => entry.id !== item.id));
                    } catch (cause) {
                      setError(
                        cause instanceof Error ? cause.message : "Could not revoke the link.",
                      );
                    }
                  }}
                >
                  Revoke link
                </Button>
              </div>
            ))}
        </section>
      )}
    </Screen>
  );
}

export function SharedLocation() {
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [message, setMessage] = useState("Loading shared location…");
  useEffect(() => {
    const token = window.location.hash.slice(1);
    if (!token) {
      setMessage("A valid sharing link is required.");
      return;
    }
    const controller = new AbortController();
    async function refresh() {
      try {
        const result = await apiRequest<{ location: Coordinates | null }>(
          "/location-shares/public",
          {
            method: "POST",
            body: JSON.stringify({ token: decodeURIComponent(token) }),
            signal: controller.signal,
          },
        );
        setPosition(result.location);
        setMessage(result.location ? "" : "Waiting for the first location update.");
      } catch {
        if (!controller.signal.aborted) {
          setPosition(null);
          setMessage("This link is expired, revoked, or unavailable.");
        }
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 12000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);
  return (
    <main className="mx-auto grid max-w-lg gap-4 p-5">
      <h1 className="text-2xl font-bold">Shared location</h1>
      {message && <p role="status">{message}</p>}
      {position && (
        <div className="ns-panel grid gap-3">
          <p>
            Last update {new Date(position.capturedAt).toLocaleString()} · accuracy{" "}
            {Math.round(position.accuracy)} m
          </p>
          <a
            target="_blank"
            rel="noreferrer"
            className="text-primary"
            href={
              "https://www.openstreetmap.org/?mlat=" +
              position.latitude +
              "&mlon=" +
              position.longitude +
              "#map=17/" +
              position.latitude +
              "/" +
              position.longitude
            }
          >
            Open coordinates on OpenStreetMap
          </a>
        </div>
      )}
    </main>
  );
}
