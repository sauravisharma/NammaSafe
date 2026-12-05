
import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Marker } from "maplibre-gl";
import { setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
setWorkerUrl(maplibreWorkerUrl);
import {
  ChevronDown,
  Crosshair,
  MapPin,
  Navigation,
  Search,
} from "lucide-react";
import "maplibre-gl/dist/maplibre-gl.css";
import { getLocation, locationAvailable } from "@/services/location-platform";
import { safetyResources } from "@/lib/safety-resources";

const center: [number, number] = [77.5946, 12.9716];

const mapStyle = "https://tiles.openfreemap.org/styles/liberty";

function markerColor(category: string) {
  if (category === "Police station") return "#456b89";
  if (category === "Hospital") return "#924c44";
  return "#746343";
}

function createMarkerElement(color: string, selected = false) {
  const element = document.createElement("div");
  element.className = "ns-map-marker";
  element.style.cssText = `
    width: ${selected ? 23 : 17}px;
    height: ${selected ? 23 : 17}px;
    border-radius: 50%;
    background: ${color};
    border: 2px solid #f8f5ed;
    box-shadow: 0 2px 9px #0008;
    cursor: pointer;
  `;
  return element;
}

export default function SafetyMapView({
  compact = false,
}: {
  compact?: boolean;
}) {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Marker[]>([]);

  const [location, setLocation] = useState<[number, number] | null>(null);
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [finding, setFinding] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);

  const visible = useMemo(
    () =>
      safetyResources.filter(
        (item) =>
          (!filter || item.category === filter) &&
          item.name.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [filter, search],
  );

  const focused = visible.find((item) => item.name === selected);

  // Initialize MapLibre once.
  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: mapStyle,
      center,
      zoom: 14,
      attributionControl: false,
    });

    mapRef.current = map;

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution:
          '© <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> · © <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>',
      }),
      "bottom-right",
    );

    if (!compact) {
      map.addControl(new maplibregl.NavigationControl(), "bottom-right");
    }

    map.on("load", () => {
      setMapReady(true);
      setMapError(false);
      map.resize();
    });

    map.on("error", () => {
      setMapError(true);
    });

    const resizeObserver = new ResizeObserver(() => map.resize());
    resizeObserver.observe(mapContainer.current);

    return () => {
      resizeObserver.disconnect();
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [compact]);

  // Display safety-resource and current-location markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    visible.forEach((place) => {
      const isSelected = place.name === selected;
      const element = createMarkerElement(
        markerColor(place.category),
        isSelected,
      );

      const popupContent = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = place.name;

      const category = document.createElement("div");
      category.textContent = place.category;

      const demo = document.createElement("small");
      demo.textContent = "Demonstration data";

      popupContent.append(name, category, demo);

      const popup = new maplibregl.Popup({ offset: 15 }).setDOMContent(
        popupContent,
      );

      const marker = new maplibregl.Marker({
        element,
        anchor: "center",
      })
        .setLngLat([place.position[1], place.position[0]])
        .setPopup(popup)
        .addTo(map);

      element.addEventListener("click", () => setSelected(place.name));

      markersRef.current.push(marker);
    });

    if (location) {
      const locationElement = createMarkerElement("#288361", true);

      const locationPopup = new maplibregl.Popup({ offset: 15 }).setText(
        "Your current location",
      );

      const locationMarker = new maplibregl.Marker({
        element: locationElement,
        anchor: "center",
      })
        .setLngLat(location)
        .setPopup(locationPopup)
        .addTo(map);

      markersRef.current.push(locationMarker);
    }
  }, [visible, selected, location, mapReady]);

  // Recenter when a resource or current location is selected.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const target = focused
      ? ([focused.position[1], focused.position[0]] as [number, number])
      : location ?? center;

    map.flyTo({
      center: target,
      zoom: 14,
      essential: true,
    });
  }, [focused, location, mapReady]);

  function locateMe() {
    if (!locationAvailable()) {
      setMessage("Location is unavailable on this device.");
      return;
    }

    setFinding(true);

    void getLocation({ timeout: 8000 })
      .then(
        (position) => {
          setLocation([
            position.coords.longitude,
            position.coords.latitude,
          ]);
          setSelected("");
          setMessage("Your location is visible on this device.");
        },
        () =>
          setMessage(
            "Location permission was denied or timed out. Showing Bengaluru.",
          ),
      )
      .finally(() => setFinding(false));
  }

  return (
    <div className={compact ? "ns-city-map ns-city-map-compact" : "ns-city-map"}>
      <section className="ns-map-stage" aria-label="Bengaluru map">
        <div
          ref={mapContainer}
          className="ns-leaflet ns-maplibre"
          aria-label="Bengaluru demonstration safety resources map"
        />

        {!mapReady && !mapError && (
          <div className="ns-map-loading" role="status">
            Loading safety map…
          </div>
        )}

        {mapError && (
          <div className="ns-map-loading" role="alert">
            Map tiles could not be loaded. Check your internet connection.
            <button
              type="button"
              onClick={() => {
                setMapError(false);
                setMapReady(false);
                mapRef.current?.setStyle(mapStyle);
              }}
            >
              Retry map
            </button>
          </div>
        )}

        <div className="ns-map-controls">
          {compact ? (
            <div className="ns-glass ns-map-chip">
              <MapPin size={15} /> Bengaluru map
            </div>
          ) : (
            <label className="ns-glass ns-map-search">
              <Search size={17} />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a demo resource"
                aria-label="Search nearby resources"
              />
            </label>
          )}

          <button
            type="button"
            className="ns-glass ns-icon-button"
            onClick={locateMe}
            disabled={finding}
            aria-label="Current location"
          >
            <Crosshair size={19} />
          </button>
        </div>

        <div className="ns-map-status">
          <span>Demo locations</span>
          {finding && <span role="status">Requesting location…</span>}
          {message && <span role="status">{message}</span>}
        </div>
      </section>

      {!compact && (
        <details className="ns-map-sheet" open>
          <summary>
            <span>Nearby assistance</span>
            <ChevronDown size={17} />
          </summary>

          <div className="ns-map-sheet-content">
            <select
              className="ns-select"
              aria-label="Resource category"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setSelected("");
              }}
            >
              <option value="">All resource types</option>
              {Array.from(
                new Set(safetyResources.map(({ category }) => category)),
              ).map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>

            {visible.length === 0 && (
              <p className="text-sm text-muted-foreground">
                No demonstration locations match.
              </p>
            )}

            {visible.map((place) => (
              <article
                key={place.name}
                className="ns-resource"
                data-selected={place.name === selected}
              >
                <button
                  type="button"
                  aria-pressed={place.name === selected}
                  onClick={() => setSelected(place.name)}
                >
                  <MapPin size={16} />
                  <span>
                    <strong>{place.name}</strong>
                    <small>{place.category} · Demo location</small>
                  </span>
                </button>

                <div className="ns-resource-links">
                  <a
                    target="_blank"
                    rel="noreferrer"
                    href={
                      "https://www.openstreetmap.org/directions?to=" +
                      place.position.join(",")
                    }
                  >
                    <Navigation size={13} /> Directions
                  </a>

                  {place.category === "Police station" && (
                    <a href="tel:112">Emergency dialer</a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
