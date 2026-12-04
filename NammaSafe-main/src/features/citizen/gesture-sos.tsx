import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fingerprint } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/context/app-context";
import { apiRequest, useMockApi } from "@/services/api";
import { isSStroke, type GesturePoint } from "@/services/gesture-sos";
import { ErrorNotice, Screen } from "./shared";
import { SosLocation } from "./sos-location";

const CANCELLATION_MS = 5000;
type ApprovedContact = { id: string; name: string; kind: "college" | "hostel" };
type RecipientLink = { id: string; name: string; token: string };
type Stroke = { pointer: number; started: number; points: GesturePoint[] };

function RecipientLinks({ id }: { id: string }) {
  const [links, setLinks] = useState<RecipientLink[]>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const configuredOrigin =
    import.meta.env["VITE_SHARING_WEB_ORIGIN"] ||
    (Capacitor.isNativePlatform() || typeof window === "undefined" ? "" : window.location.origin);
  const origin =
    /^https:\/\//i.test(configuredOrigin) ||
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/i.test(configuredOrigin)
      ? configuredOrigin
      : "";

  async function loadLinks() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest<RecipientLink[]>(`/sos/${id}/recipient-links`, {
        signal: controller.signal,
      });
      setLinks(result);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : "Could not load recipient links.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      <p className="ns-disclosure">
        Delivery is simulated. Share each private link only with its named recipient. Anyone with
        that link can view updates until you end the session.
      </p>
      {origin ? (
        <>
          {!links && (
            <Button
              className="w-fit"
              variant="outline"
              disabled={busy}
              onClick={() => void loadLinks()}
            >
              {busy ? "Loading…" : "Show recipient links"}
            </Button>
          )}
          {links?.map(({ id: recipientId, name, token }) => (
            <Button
              key={recipientId}
              className="w-fit"
              variant="outline"
              onClick={async () => {
                setError("");
                try {
                  const url = new URL("/shared-location", origin);
                  url.hash = token;
                  await navigator.clipboard.writeText(url.href);
                  setMessage(`Link for ${name} copied.`);
                } catch {
                  setError("Could not copy the location link.");
                }
              }}
            >
              Copy link for {name}
            </Button>
          ))}
          {links?.length === 0 && <p role="status">There are no authorized recipient links.</p>}
        </>
      ) : (
        <p className="ns-disclosure">
          A recipient web address with HTTPS is required to share links.
        </p>
      )}
      {message && <p role="status">{message}</p>}
      <ErrorNotice message={error} />
    </div>
  );
}

export function GestureSos() {
  const { account, activeSos, contacts, online, startSos, endSos, isSosStarting } = useApp();
  const approved = useQuery({
    queryKey: ["gesture-sos-approved", account?.id],
    enabled: !useMockApi && account?.role === "citizen" && online,
    queryFn: ({ signal }) => apiRequest<ApprovedContact[]>("/sos/approved-contacts", { signal }),
  });
  const [selected, setSelected] = useState<string[]>([]);
  const [ink, setInk] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [foreground, setForeground] = useState(true);
  const [closing, setClosing] = useState(false);
  const stroke = useRef<Stroke>(null);
  const countdown = useRef<{ timeout: number; tick: number }>(null);
  const submission = useRef<AbortController>(null);
  const requestId = useRef("");
  const foregroundRef = useRef(true);
  const active = activeSos?.status === "active" || activeSos?.status === "acknowledged";
  const verified = contacts.filter((contact) => contact.verified);
  const recipients = selected.filter((id) => verified.some((contact) => contact.id === id));

  const clearCountdown = useCallback(() => {
    if (!countdown.current) return;
    window.clearTimeout(countdown.current.timeout);
    window.clearInterval(countdown.current.tick);
    countdown.current = null;
  }, []);

  const cancel = useCallback(() => {
    clearCountdown();
    stroke.current = null;
    setInk("");
    setSeconds(0);
    setNotice("Gesture cancelled.");
  }, [clearCountdown]);

  useEffect(() => {
    let disposed = false;
    let nativeActive = true;
    let removeNativeListener: (() => void) | undefined;
    function updateForeground() {
      const visible = nativeActive && document.visibilityState === "visible";
      foregroundRef.current = visible;
      setForeground(visible);
      if (!visible) {
        submission.current?.abort();
        cancel();
      }
    }
    document.addEventListener("visibilitychange", updateForeground);
    updateForeground();
    if (Capacitor.isNativePlatform()) {
      void App.addListener("appStateChange", ({ isActive }) => {
        if (disposed) return;
        nativeActive = isActive;
        updateForeground();
      })
        .then((handle) => {
          if (disposed) void handle.remove();
          else removeNativeListener = () => void handle.remove();
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      foregroundRef.current = false;
      document.removeEventListener("visibilitychange", updateForeground);
      removeNativeListener?.();
      clearCountdown();
      submission.current?.abort();
    };
  }, [cancel, clearCountdown]);

  useEffect(() => {
    if (!online && countdown.current) cancel();
  }, [cancel, online]);

  const canDraw =
    foreground &&
    online &&
    !active &&
    !isSosStarting &&
    !seconds &&
    !useMockApi &&
    recipients.length > 0 &&
    Boolean(approved.data?.length);

  function beginCountdown() {
    if (countdown.current || submission.current || !foregroundRef.current) return;
    const expires = performance.now() + CANCELLATION_MS;
    setNotice("");
    setSeconds(5);
    countdown.current = {
      tick: window.setInterval(
        () => setSeconds(Math.max(1, Math.ceil((expires - performance.now()) / 1000))),
        200,
      ),
      timeout: window.setTimeout(() => {
        clearCountdown();
        setSeconds(0);
        setInk("");
        if (!foregroundRef.current || document.visibilityState !== "visible") return;
        const controller = new AbortController();
        submission.current = controller;
        requestId.current ||= crypto.randomUUID();
        void startSos(recipients, undefined, requestId.current, {
          gesture: true,
          signal: controller.signal,
        })
          .then((result) => {
            if (controller.signal.aborted) return;
            if (result) requestId.current = "";
            if (result?.status === "ended") {
              setNotice("That request was already resolved. Draw S again to start a new session.");
            }
          })
          .catch((cause) => {
            if (!controller.signal.aborted)
              setError(cause instanceof Error ? cause.message : "GestureSOS could not start.");
          })
          .finally(() => {
            submission.current = null;
          });
      }, CANCELLATION_MS),
    };
  }

  function addPoint(event: PointerEvent<SVGSVGElement>) {
    const current = stroke.current;
    if (!current || current.pointer !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const point = {
      x: ((event.clientX - rect.left) / rect.width) * 100,
      y: ((event.clientY - rect.top) / rect.height) * 100,
    };
    const previous = current.points.at(-1);
    if (
      (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) >= 0.5) &&
      current.points.length < 600
    ) {
      current.points.push(point);
      setInk(current.points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
    }
  }

  return (
    <Screen active="sos" title="GestureSOS" subtitle="Draw an S to start a silent SOS countdown.">
      <div className="ns-sos-layout">
        <p className="ns-panel ns-disclosure">
          Alerts are simulated. No SMS or emergency service is contacted.
        </p>
        {active && activeSos.gesture ? (
          <section className="ns-panel grid gap-3">
            <h2 className="text-xl font-bold">GestureSOS active</h2>
            <p className="text-sm">Simulated recipients: {activeSos.recipients.join(", ")}.</p>
            {foreground && !closing && <SosLocation id={activeSos.id} online={online} automatic />}
            {!closing && <RecipientLinks key={activeSos.id} id={activeSos.id} />}
            <Button
              variant="destructive"
              className="w-fit"
              disabled={closing}
              onClick={async () => {
                setClosing(true);
                setError("");
                try {
                  if (await endSos()) {
                    requestId.current = "";
                    setNotice("Session resolved. Location sharing stopped.");
                  }
                } catch (cause) {
                  setError(
                    cause instanceof Error ? cause.message : "Could not resolve the emergency.",
                  );
                } finally {
                  setClosing(false);
                }
              }}
            >
              {closing ? "Resolving…" : "Resolve emergency"}
            </Button>
          </section>
        ) : active ? (
          <Button asChild variant="outline">
            <Link to="/sos/active">View active SOS</Link>
          </Button>
        ) : (
          <>
            <section className="ns-panel grid gap-3">
              {seconds > 0 ? (
                <>
                  <p role="status">Gesture recognized. Starting in {seconds} seconds.</p>
                  <Button onClick={cancel} variant="outline">
                    Cancel GestureSOS
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-sm">
                    <Fingerprint size={18} /> Draw one continuous S.
                  </div>
                  <svg
                    role="img"
                    aria-label="GestureSOS drawing pad"
                    aria-disabled={!canDraw}
                    viewBox="0 0 100 100"
                    className="mx-auto aspect-square w-full max-w-72 touch-none rounded-2xl border border-border bg-background"
                    onPointerDown={(event) => {
                      if (stroke.current) {
                        cancel();
                        return;
                      }
                      if (!canDraw || !event.isPrimary || event.button !== 0) return;
                      event.currentTarget.setPointerCapture(event.pointerId);
                      setError("");
                      setNotice("");
                      stroke.current = {
                        pointer: event.pointerId,
                        started: performance.now(),
                        points: [],
                      };
                      addPoint(event);
                    }}
                    onPointerMove={addPoint}
                    onPointerUp={(event) => {
                      const current = stroke.current;
                      if (!current || current.pointer !== event.pointerId) return;
                      addPoint(event);
                      stroke.current = null;
                      if (canDraw && isSStroke(current.points, performance.now() - current.started))
                        beginCountdown();
                      else {
                        setInk("");
                        setNotice("S not recognized. Try one large, continuous stroke.");
                      }
                    }}
                    onPointerCancel={() => {
                      if (stroke.current) cancel();
                    }}
                    onLostPointerCapture={() => {
                      if (stroke.current) cancel();
                    }}
                  >
                    <path
                      d="M74 20 C57 9 24 14 24 34 C24 51 76 46 76 66 C76 86 45 93 26 80"
                      fill="none"
                      stroke="currentColor"
                      opacity="0.22"
                      strokeWidth="1.4"
                      strokeDasharray="2 3"
                    />
                    <polyline
                      points={ink}
                      fill="none"
                      stroke="var(--primary)"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <p className="text-sm text-muted-foreground">
                    {isSosStarting
                      ? "Creating the session…"
                      : "Keep this screen open for foreground location updates."}
                  </p>
                </>
              )}
            </section>
            <fieldset className="ns-panel grid gap-2" disabled={seconds > 0 || isSosStarting}>
              <legend className="px-1 text-sm font-semibold">Trusted contacts</legend>
              {verified.map((contact) => (
                <label className="ns-sos-recipient text-sm" key={contact.id}>
                  <input
                    type="checkbox"
                    checked={selected.includes(contact.id)}
                    onChange={(event) => {
                      const { checked } = event.target;
                      setSelected((ids) =>
                        checked ? [...ids, contact.id] : ids.filter((id) => id !== contact.id),
                      );
                    }}
                  />
                  {contact.name}
                </label>
              ))}
              {!verified.length && (
                <p className="text-sm">Add and verify a trusted contact first.</p>
              )}
              <Link className="ns-text-link" to="/contacts">
                Manage trusted contacts
              </Link>
            </fieldset>
            <section className="ns-panel grid gap-2">
              <h2 className="text-sm font-semibold">Approved emergency contacts</h2>
              {approved.data?.map((contact) => (
                <p className="text-sm" key={contact.id}>
                  {contact.name} · {contact.kind}
                </p>
              ))}
              {approved.data?.length === 0 && (
                <p className="text-sm">
                  Your deployment has no approved college or hostel contacts.
                </p>
              )}
              {approved.isFetching && <p className="text-sm">Loading approved contacts…</p>}
              {approved.isError && (
                <Button variant="outline" onClick={() => void approved.refetch()}>
                  Retry loading approved contacts
                </Button>
              )}
            </section>
            {useMockApi && <p className="text-sm">GestureSOS requires the NammaSafe backend.</p>}
            {!online && <p className="text-sm">Reconnect to start GestureSOS.</p>}
          </>
        )}
        {notice && <p role="status">{notice}</p>}
        <ErrorNotice message={error} />
        <Button asChild variant="outline">
          <Link to="/sos">Emergency SOS controls</Link>
        </Button>
      </div>
    </Screen>
  );
}
