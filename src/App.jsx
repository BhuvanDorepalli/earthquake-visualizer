import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  ScaleControl,
  ZoomControl,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix Leaflet default icons
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const FEED_URL =
  "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson";

const fmtDate = (ms) => new Date(ms).toLocaleString();
const hoursAgo = (ms) => (Date.now() - ms) / (1000 * 60 * 60);

function magColor(m) {
  if (m >= 6) return "#b10026";
  if (m >= 5) return "#e31a1c";
  if (m >= 4) return "#fc4e2a";
  if (m >= 3) return "#fd8d3c";
  if (m >= 2) return "#feb24c";
  if (m >= 1) return "#fed976";
  return "#ffffcc";
}

function magRadius(m) {
  if (m <= 0) return 3;
  return 3 + m * 3;
}

function FitToBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points || points.length === 0) return;
    const latlngs = points.map((p) => [
      p.geometry.coordinates[1],
      p.geometry.coordinates[0],
    ]);
    const bounds = L.latLngBounds(latlngs);
    try {
      map.fitBounds(bounds.pad(0.2), { animate: true });
    } catch {}
  }, [points, map]);
  return null;
}

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [minMag, setMinMag] = useState(2);
  const [timeWindowHours, setTimeWindowHours] = useState(12);

  const controllerRef = useRef(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      controllerRef.current?.abort?.();
      controllerRef.current = new AbortController();
      const res = await fetch(FEED_URL, { signal: controllerRef.current.signal });
      if (!res.ok) throw new Error(`Network error: ${res.status}`);
      const json = await res.json();
      setData(json);
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message || "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, 5 * 60 * 1000);
    return () => {
      clearInterval(id);
      controllerRef.current?.abort?.();
    };
  }, []);

  const features = data?.features || [];
  const filtered = useMemo(() => {
    return features.filter((f) => {
      const m = f.properties?.mag ?? 0;
      const t = f.properties?.time ?? 0;
      if (m < minMag) return false;
      if (hoursAgo(t) > timeWindowHours) return false;
      return true;
    });
  }, [features, minMag, timeWindowHours]);

  return (
    <div className="w-full min-h-screen flex flex-col">
      {/* Header */}
      <header className="p-3 bg-emerald-600 text-white text-lg font-bold text-center">
  🌍 Earthquake Visualizer
</header>


      <div className="flex flex-1">
        {/* Sidebar */}
        <aside className="w-80 bg-gray-50 border-r p-4 flex flex-col">
          <h2 className="font-semibold mb-2">Filters</h2>
          <label className="block mb-3">
            <span className="text-sm">Min Magnitude: {minMag}</span>
            <input
              type="range"
              min={0}
              max={7}
              step={0.1}
              value={minMag}
              onChange={(e) => setMinMag(parseFloat(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="block mb-3">
            <span className="text-sm">Time Window (hrs): {timeWindowHours}</span>
            <input
              type="range"
              min={1}
              max={24}
              step={1}
              value={timeWindowHours}
              onChange={(e) => setTimeWindowHours(parseInt(e.target.value))}
              className="w-full"
            />
          </label>
          <button
            onClick={fetchData}
            className="mb-4 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded shadow"
          >
            Refresh
          </button>

          {/* Legend */}
          <h2 className="font-semibold mb-2">Legend</h2>
          <div className="space-y-1 text-sm">
            {[6, 5, 4, 3, 2, 1, 0].map((m) => (
              <div key={m} className="flex items-center gap-2">
                <span
                  className="inline-block w-4 h-4 rounded"
                  style={{ background: magColor(m + 0.1) }}
                ></span>
                M {m}+
              </div>
            ))}
          </div>

          {/* Earthquake List */}
          <h2 className="font-semibold mt-4 mb-2">Recent Quakes</h2>
          <div className="flex-1 overflow-y-auto border-t pt-2 space-y-2">
            {loading && <p className="text-gray-500">Loading...</p>}
            {error && <p className="text-red-600">Error: {error}</p>}
            {!loading && filtered.length === 0 && (
              <p className="text-gray-500">No earthquakes found.</p>
            )}
            {filtered.slice(0, 20).map((f) => {
              const p = f.properties || {};
              return (
                <div
                  key={f.id}
                  className="p-2 border rounded bg-white shadow-sm"
                >
                  <div className="font-semibold text-emerald-700">
                    M {p.mag} – {p.place}
                  </div>
                  <div className="text-xs text-gray-600">
                    {fmtDate(p.time)}
                  </div>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-blue-600 underline"
                  >
                    More info
                  </a>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Map */}
        <main className="flex-1">
          <MapContainer
            className="h-full w-full"
            center={[20, 0]}
            zoom={2}
            zoomControl={false}
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
            />
            <ZoomControl position="bottomright" />
            <ScaleControl position="bottomleft" />
            {filtered.map((f) => {
              const p = f.properties || {};
              const [lon, lat, depth] = f.geometry?.coordinates || [0, 0, 0];
              const mag = p.mag ?? 0;
              return (
                <CircleMarker
                  key={f.id}
                  center={[lat, lon]}
                  radius={magRadius(mag)}
                  pathOptions={{
                    color: magColor(mag),
                    fillColor: magColor(mag),
                    fillOpacity: 0.6,
                    weight: 1,
                  }}
                >
                  <Popup>
                    <div>
                      <strong>{p.place || "Unknown"}</strong>
                      <br />
                      Magnitude: {mag}
                      <br />
                      Depth: {depth.toFixed(1)} km
                      <br />
                      Time: {fmtDate(p.time)}
                      <br />
                      <a href={p.url} target="_blank" rel="noreferrer">
                        More info ↗
                      </a>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
            <FitToBounds points={filtered} />
          </MapContainer>
        </main>
      </div>
    </div>
  );
}
