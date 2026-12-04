import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest, json } from "@/services/api";
import { locationAvailable, watchLocation } from "@/services/location-platform";

export function SosLocation({
  id,
  online,
  automatic = false,
}: {
  id: string;
  online: boolean;
  automatic?: boolean;
}) {
  const [enabled, setEnabled] = useState(automatic);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!enabled || !online) return;
    if (!locationAvailable()) {
      setStatus("Location is unavailable on this device.");
      return;
    }
    const controller = new AbortController();
    setStatus("Waiting for a location update…");
    let last = 0;
    let sending = false;
    const stop = watchLocation(
      ({ coords, timestamp }) => {
        const current = Date.now();
        if (controller.signal.aborted || sending || current - last < 8000) return;
        last = current;
        sending = true;
        void apiRequest("/sos/" + id + "/location", {
          ...json("POST", {
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            capturedAt: new Date(timestamp).toISOString(),
          }),
          signal: controller.signal,
        })
          .then(() => {
            if (!controller.signal.aborted) setStatus("Location updated.");
          })
          .catch(() => {
            if (!controller.signal.aborted) setStatus("The latest location could not be uploaded.");
          })
          .finally(() => {
            sending = false;
          });
      },
      () => {
        if (!controller.signal.aborted)
          setStatus("Location permission was denied or is unavailable.");
      },
      automatic ? { maximumAge: 0, enableHighAccuracy: true } : undefined,
    );
    return () => {
      controller.abort();
      stop();
    };
  }, [automatic, enabled, id, online, attempt]);
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted-foreground">
        Foreground updates continue while this screen is open.
      </p>
      {automatic ? (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => setAttempt(attempt + 1)}
          disabled={!online}
        >
          Retry location
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            if (enabled) {
              setEnabled(false);
              setStatus("Foreground location updates stopped.");
            } else if (!locationAvailable()) setStatus("Location is unavailable on this device.");
            else {
              setEnabled(true);
              setStatus("Waiting for a location update…");
            }
          }}
        >
          {enabled ? "Stop location updates" : "Enable location updates"}
        </Button>
      )}
      {enabled && !online && (
        <p role="status" className="text-sm">
          Location updates are paused while offline.
        </p>
      )}
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
    </div>
  );
}
