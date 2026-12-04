import { useEffect, useState } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, ZoomControl, useMap } from "react-leaflet";
import type { LatLngTuple } from "leaflet";
import { ChevronDown, Crosshair, MapPin, Navigation, Search } from "lucide-react";
import "leaflet/dist/leaflet.css";
import { getLocation, locationAvailable } from "@/services/location-platform";
import { safetyResources } from "@/lib/safety-resources";

const center: LatLngTuple = [12.9716, 77.5946];

function Recenter({ position }: { position: LatLngTuple }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, 14);
  }, [map, position]);
  return null;
}

export default function SafetyMapView({ compact = false }: { compact?: boolean }) {
  const [location, setLocation] = useState<LatLngTuple | null>(null);
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [finding, setFinding] = useState(false);
  const [tilesFailed, setTilesFailed] = useState(false);
  const [tileAttempt, setTileAttempt] = useState(0);
  function locateMe() {
    if (!locationAvailable()) {
      setMessage("Location is unavailable on this device.");
      return;
    }
    setFinding(true);
    void getLocation({ timeout: 8000 })
      .then(
        (position) => {
          setLocation([position.coords.latitude, position.coords.longitude]);
          setSelected("");
          setMessage("Your location is visible on this device.");
        },
        () => setMessage("Location permission was denied or timed out. Showing Bengaluru."),
      )
      .finally(() => setFinding(false));
  }
  const visible = safetyResources.filter(
    (item) =>
      (!filter || item.category === filter) &&
      item.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const focused = visible.find((item) => item.name === selected);
  return (
    <div className={compact ? "ns-city-map ns-city-map-compact" : "ns-city-map"}>
      <section className="ns-map-stage" aria-label="Bengaluru map">
        <MapContainer
          center={center}
          zoom={14}
          scrollWheelZoom={false}
          zoomControl={false}
          className="ns-leaflet"
          aria-label="Bengaluru demonstration safety resources map"
        >
          <Recenter position={focused?.position ?? location ?? center} />
          {!compact && <ZoomControl position="bottomright" />}
          <TileLayer
            key={tileAttempt}
            className="ns-map-tiles"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
            eventHandlers={{ tileerror: () => setTilesFailed(true) }}
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {location && (
            <CircleMarker
              center={location}
              radius={8}
              pathOptions={{ color: "#eefbf3", fillColor: "#288361", fillOpacity: 1, weight: 2 }}
            >
              <Popup>Your current location</Popup>
            </CircleMarker>
          )}
          {visible.map((place) => (
            <CircleMarker
              key={place.name}
              center={place.position}
              radius={place.name === selected ? 9 : 6}
              pathOptions={{
                color: "#f8f5ed",
                fillColor:
                  place.category === "Police station"
                    ? "#456b89"
                    : place.category === "Hospital"
                      ? "#924c44"
                      : "#746343",
                fillOpacity: 1,
                weight: 1.5,
              }}
              eventHandlers={{ click: () => setSelected(place.name) }}
            >
              <Popup>
                <strong>{place.name}</strong>
                <br />
                {place.category}
                <br />
                <small>Demonstration data</small>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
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
          {tilesFailed && (
            <button
              type="button"
              onClick={() => {
                setTilesFailed(false);
                setTileAttempt((attempt) => attempt + 1);
              }}
            >
              Map tiles unavailable · Retry
            </button>
          )}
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
              {Array.from(new Set(safetyResources.map(({ category }) => category))).map(
                (category) => (
                  <option key={category}>{category}</option>
                ),
              )}
            </select>
            {visible.length === 0 && (
              <p className="text-sm text-muted-foreground">No demonstration locations match.</p>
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
                    href={"https://www.openstreetmap.org/directions?to=" + place.position.join(",")}
                  >
                    <Navigation size={13} /> Directions
                  </a>
                  {place.category === "Police station" && <a href="tel:112">Emergency dialer</a>}
                </div>
              </article>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
