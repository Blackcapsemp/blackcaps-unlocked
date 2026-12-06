import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import L from "leaflet";
import "leaflet.markercluster";
import { Hand, Minus, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PortraitCity } from "@/lib/roster-map-portraits";

type MapArtist = { id: string; slug: string; name: string; style: string; city: string; cityKey: string; img: string | null };
type Props = { cities: PortraitCity[]; artists: MapArtist[]; selected: string; onSelect: (key: string) => void; onViewAll: () => void; resetKey: number };
const mainlandBounds: L.LatLngBoundsExpression = [[35.1, -9.7], [44.2, 4.6]];
const islandBounds: L.LatLngBoundsExpression = [[27.3, -18.5], [29.7, -13]];

export default function SpainRosterMap({ cities, artists, selected, onSelect, onViewAll, resetKey }: Props) {
  const mainEl = useRef<HTMLDivElement>(null);
  const islandEl = useRef<HTMLDivElement>(null);
  const maps = useRef<L.Map[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const [touchEnabled, setTouchEnabled] = useState(false);
  const [tileError, setTileError] = useState(false);
  const clusters = useRef<L.MarkerClusterGroup[]>([]);
  const popupRef = useRef<L.Popup | null>(null);
  const [popup, setPopup] = useState<{ host: HTMLElement; artists: MapArtist[]; title: string } | null>(null);
  const closePopup = () => { maps.current.forEach((map) => map.closePopup()); };

  useEffect(() => {
    if (!popup) return;
    const frame = requestAnimationFrame(() => popupRef.current?.update());
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") maps.current.forEach((map) => map.closePopup()); };
    document.addEventListener("keydown", escape);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("keydown", escape); };
  }, [popup]);

  useEffect(() => {
    if (!mainEl.current || !islandEl.current) return;
    const instances = [mainEl.current, islandEl.current].map((el, i) => {
      const map = L.map(el, { zoomControl: false, zoomSnap: 0.25, scrollWheelZoom: false, attributionControl: true, minZoom: 3, maxZoom: 16, dragging: !L.Browser.mobile, tapHold: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      }).on("tileerror", () => setTileError(true)).addTo(map);
      map.fitBounds(i === 0 ? mainlandBounds : islandBounds, { padding: [12, 12] });
      return map;
    });
    maps.current = instances;
    const observer = new ResizeObserver(() => instances.forEach((map, i) => {
      map.invalidateSize();
      if (!selectedRef.current) map.fitBounds(i === 0 ? mainlandBounds : islandBounds, { animate: false, padding: [12, 12] });
    }));
    observer.observe(mainEl.current);
    observer.observe(islandEl.current);
    return () => { observer.disconnect(); instances.forEach((map) => map.remove()); maps.current = []; };
  }, []);

  useEffect(() => {
    const selectedKeys = selectedRef.current.split("|");
    const openCard = (map: L.Map, location: L.LatLng, keys: string[]) => {
      maps.current.forEach((instance) => instance.closePopup());
      const host = document.createElement("div");
      const card = L.popup({ className: "roster-artist-popup", closeButton: false, closeOnClick: true, autoPan: true, autoPanPadding: [12, 12], maxWidth: Math.min(320, map.getSize().x - 40), minWidth: 220, offset: [0, -20] }).setLatLng(location).setContent(host);
      card.on("remove", () => { if (popupRef.current === card) { popupRef.current = null; setPopup(null); } });
      popupRef.current = card;
      card.openOn(map);
      setPopup({ host, artists: artists.filter((artist) => keys.includes(artist.cityKey)), title: cities.filter((city) => keys.includes(city.key)).map((city) => city.name).join(", ") });
      onSelectRef.current(keys.join("|"));
    };
    const layers = maps.current.map((map) => L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 80, zoomToBoundsOnClick: false,
      iconCreateFunction: (cluster) => {
        const children = cluster.getAllChildMarkers();
        const count = children.reduce((sum, marker) => sum + Number((marker.options as L.MarkerOptions & { artistCount?: number }).artistCount ?? 0), 0);
        const isSelected = children.some((marker) => selectedRef.current.split("|").includes((marker.options as L.MarkerOptions & { cityKey?: string }).cityKey ?? ""));
        return L.divIcon({ className: `roster-marker roster-cluster${isSelected ? " is-selected" : ""}`, html: `<span class="roster-marker-face">${count}</span>`, iconSize: [48, 48], iconAnchor: [24, 24] });
      },
    }).on("clusterclick", (e: L.LeafletEvent) => {
      const cluster = (e as L.LeafletEvent & { layer: L.MarkerCluster }).layer;
      const keys = cluster.getAllChildMarkers().map((m: L.Marker) => (m.options as L.MarkerOptions & { cityKey?: string }).cityKey).filter((k: string | undefined): k is string => Boolean(k));
      openCard(map, cluster.getLatLng(), keys);
    }).addTo(map));
    clusters.current = layers;
    for (const city of cities) {
      if (!city.location) continue;
      const { lat, lng } = city.location;
      const island = lat < 31 && lng < -12;
      const face = document.createElement("span");
      face.className = "roster-marker-face";
      const stack = document.createElement("span");
      stack.className = "roster-portrait-stack";
      for (const portrait of city.portraits) {
        const avatar = document.createElement("span");
        avatar.className = "roster-portrait";
        avatar.textContent = portrait.name.trim().split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join("").toUpperCase() || "♪";
        if (portrait.img) {
          const image = document.createElement("img");
          image.src = portrait.img;
          image.alt = "";
          image.width = 52;
          image.height = 52;
          image.decoding = "async";
          image.addEventListener("error", () => image.remove(), { once: true });
          avatar.appendChild(image);
        }
        stack.appendChild(avatar);
      }
      face.appendChild(stack);
      if (city.count > 1 || !city.portraits.length) {
        const count = document.createElement("span");
        count.className = "roster-portrait-count";
        count.textContent = String(city.count);
        face.appendChild(count);
      }
      const multiple = city.count > 1;
      const width = multiple ? 80 : 52;
      const icon = L.divIcon({ className: `roster-marker roster-photo-marker${multiple ? " is-multiple" : ""}${selectedKeys.includes(city.key) ? " is-selected" : ""}`, html: face, iconSize: [width, 52], iconAnchor: [width / 2, 26] });
      const marker = L.marker([lat, lng], { icon, title: `${city.name}: ${city.count} artistas`, alt: `${city.name}: ${city.count} artistas`, artistCount: city.count, cityKey: city.key, keyboard: true, zIndexOffset: selectedKeys.includes(city.key) ? 1000 : 0 } as L.MarkerOptions & { artistCount: number; cityKey: string });
      const label = document.createElement("span");
      label.textContent = `${city.name} · ${city.count} ${city.count === 1 ? "artista" : "artistas"}`;
      marker.bindTooltip(label, { direction: "top" });
      marker.on("click", () => { const map = maps.current[island ? 1 : 0]; if (map) openCard(map, marker.getLatLng(), [city.key]); });
      layers[island ? 1 : 0]?.addLayer(marker);
    }
    return () => { maps.current.forEach((map) => map.closePopup()); layers.forEach((layer, i) => maps.current[i]?.removeLayer(layer)); clusters.current = []; };
  }, [cities, artists]);

  useEffect(() => {
    const keys = selected.split("|");
    clusters.current.forEach((layer) => {
      layer.eachLayer((entry) => {
        if (!(entry instanceof L.Marker)) return;
        const key = (entry.options as L.MarkerOptions & { cityKey?: string }).cityKey;
        const active = Boolean(key && keys.includes(key));
        entry.getElement()?.classList.toggle("is-selected", active);
        entry.setZIndexOffset(active ? 1000 : 0);
      });
      layer.refreshClusters();
    });
    if (!selected) maps.current.forEach((map) => map.closePopup());
    if (popupRef.current) return;
    if (selected.includes("|")) return;
    const city = cities.find((c) => c.key === selected);
    if (!city?.location) {
      maps.current[0]?.fitBounds(mainlandBounds, { animate: false, padding: [12, 12] });
      maps.current[1]?.fitBounds(islandBounds, { animate: false, padding: [12, 12] });
      return;
    }
    const { lat, lng } = city.location;
    maps.current[lat < 31 && lng < -12 ? 1 : 0]?.setView([lat, lng], 10, { animate: false });
  }, [selected, resetKey, cities]);

  useEffect(() => {
    maps.current.forEach((map) => {
      if (touchEnabled || !L.Browser.mobile) map.dragging.enable(); else map.dragging.disable();
      if (touchEnabled) map.touchZoom.enable(); else map.touchZoom.disable();
    });
  }, [touchEnabled]);

  const controls = (index: number) => !popup && (
    <div className="absolute top-3 right-3 z-[500] flex flex-col gap-1">
      <Button variant="default" size="icon" title="Acercar" aria-label={index ? "Acercar Canarias" : "Acercar España"} onClick={() => maps.current[index]?.zoomIn()}><Plus /></Button>
      <Button variant="default" size="icon" title="Alejar" aria-label={index ? "Alejar Canarias" : "Alejar España"} onClick={() => maps.current[index]?.zoomOut()}><Minus /></Button>
    </div>
  );

  return (
    <div className="roster-map relative isolate overflow-hidden rounded-md border border-graphite/20">
      {popup && createPortal(
        <div role="dialog" aria-label={`Artistas en ${popup.title}`} className="roster-popup-card">
          <div className="flex items-center justify-between gap-3 border-b border-graphite/15 pb-2 mb-3">
            <strong className="text-sm break-words min-w-0">{popup.title}</strong>
            <Button variant="ghost" size="icon" className="shrink-0 h-8 w-8 text-graphite" aria-label="Cerrar ficha del mapa" onClick={closePopup}><X /></Button>
          </div>
          <ul className="roster-popup-list">
            {popup.artists.map((artist) => <li key={`${artist.cityKey}-${artist.id}`} className="border-b border-graphite/15 pb-3 mb-3 last:border-0 last:mb-0">
              <div className="flex gap-3 items-center">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-graphite text-corp-white grid place-items-center font-semibold">
                  {artist.name.charAt(0)}
                  {artist.img && <img src={artist.img} alt={`Foto de ${artist.name}`} className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.hidden = true; }} />}
                </div>
                <div className="min-w-0"><strong className="text-base break-words">{artist.name}</strong><div className="text-xs mt-1">{artist.style} · {artist.city}</div></div>
              </div>
              <div className="flex flex-wrap gap-2 mt-3">
                <Button asChild size="sm" variant="outline" className="roster-popup-profile"><Link to="/artistas/$slug" params={{ slug: artist.slug }}>Ver perfil</Link></Button>
                <Button asChild size="sm" className="roster-popup-booking"><Link to="/contacto" search={{ type: "booking", artist: artist.id }}>Solicitar contratación</Link></Button>
              </div>
            </li>)}
          </ul>
          {popup.artists.length > 3 && <Button variant="ghost" size="sm" className="w-full text-graphite" onClick={() => { closePopup(); onViewAll(); }}>Ver todos ({popup.artists.length})</Button>}
        </div>, popup.host,
      )}
      <p className="absolute bottom-2 right-2 z-[500] hidden md:block bg-ivory/95 text-graphite text-xs font-semibold px-3 py-1.5 rounded-sm shadow">Selecciona una ciudad para descubrir sus artistas</p>
      <div ref={mainEl} aria-label="Mapa de España peninsular, Baleares, Ceuta y Melilla" className="h-[420px] md:h-[560px] w-full" />
      {controls(0)}
      <div className={`absolute left-3 top-3 z-[500] flex gap-2${popup ? " hidden" : ""}`}>
        <Button size="icon" title="Vista inicial de España" aria-label="Vista inicial de España" onClick={() => { onSelectRef.current(""); maps.current[0]?.fitBounds(mainlandBounds); maps.current[1]?.fitBounds(islandBounds); }}><RotateCcw /></Button>
        <Button size="icon" aria-label="Activar movimiento táctil del mapa" title="Movimiento táctil del mapa" aria-pressed={touchEnabled} onClick={() => setTouchEnabled((value) => !value)}><Hand /></Button>
      </div>
      <div className="relative md:absolute md:bottom-8 md:left-3 md:w-[300px] border-t md:border border-graphite/25 z-[500] bg-ivory">
        <p className="px-3 py-1 text-xs font-semibold uppercase text-graphite">Islas Canarias</p>
        <div ref={islandEl} aria-label="Mapa interactivo de las Islas Canarias" className="h-[175px] w-full" />
        {controls(1)}
      </div>
      {tileError && <p role="status" className="absolute bottom-1 left-2 z-[500] bg-ivory text-graphite text-xs px-2">No se han podido cargar algunas zonas del mapa. El filtro de ciudades sigue disponible.</p>}
    </div>
  );
}