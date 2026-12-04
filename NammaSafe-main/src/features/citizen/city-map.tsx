import { lazy, Suspense, useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { useApp } from "@/context/app-context";
import { safetyResources } from "@/lib/safety-resources";

const SafetyMap = lazy(() => import("@/components/maps/safety-map-view"));

export function CityMap({ compact = false }: { compact?: boolean }) {
  const { online } = useApp();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!online)
    return (
      <section className="ns-panel grid gap-2">
        <h2 className="font-semibold">Map offline</h2>
        <p className="text-sm text-muted-foreground">
          Reconnect to view the map. These Bengaluru locations are for demonstration.
        </p>
        {!compact && (
          <ul className="text-sm">
            {safetyResources.map((item) => (
              <li key={item.name}>{item.name}</li>
            ))}
          </ul>
        )}
      </section>
    );
  const loading = (
    <div className={"ns-map-loading " + (compact ? "ns-map-loading-compact" : "")} role="status">
      <MapPin size={19} /> Loading Bengaluru map…
    </div>
  );
  return mounted ? (
    <Suspense fallback={loading}>
      <SafetyMap compact={compact} />
    </Suspense>
  ) : (
    loading
  );
}
