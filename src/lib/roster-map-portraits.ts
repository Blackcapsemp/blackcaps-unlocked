import { cityKey, type CityGroup, type CityLocation } from "./roster-cities";

export type MapPortrait = { name: string; img: string | null };
export type PortraitCity = CityGroup & { portraits: MapPortrait[] };

/** Uses only the already-filtered public roster and its existing display URLs. */
export function withMapPortraits(
  cities: CityGroup[],
  artists: (MapPortrait & { city: string })[],
  resolve: (city: string) => CityLocation | null,
): PortraitCity[] {
  const portraits = new Map<string, MapPortrait[]>();
  for (const artist of artists) {
    const key = cityKey(artist.city, resolve);
    const group = portraits.get(key) ?? [];
    if (group.length < 3) group.push({ name: artist.name, img: artist.img });
    portraits.set(key, group);
  }
  return cities.map((city) => ({ ...city, portraits: portraits.get(city.key) ?? [] }));
}