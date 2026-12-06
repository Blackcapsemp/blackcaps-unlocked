import { describe, expect, it } from "vitest";
import { createCityResolver, filterRoster, groupCities } from "./roster-cities";
import { withMapPortraits } from "./roster-map-portraits";

const resolve = createCityResolver([["Valencia", 39.46975, -0.37739, 814208, ["València"]]]);
const artists = Array.from({ length: 5 }, (_, i) => ({
  name: `Artista ${i}`, city: i === 0 ? "València" : "Valencia",
  style: i === 0 ? "Rap" : "DJ", img: i === 0 ? null : `/api/public/artist-photo/artist-${i}`,
}));

describe("Map portraits from the filtered public roster", () => {
  it("keeps a single artist without a photo available for the fallback marker", () => {
    const filtered = filterRoster(artists, "Rap", "", resolve);
    const city = withMapPortraits(groupCities(filtered, resolve), filtered, resolve)[0];
    expect(city?.count).toBe(1);
    expect(city?.portraits).toEqual([{ name: "Artista 0", img: null }]);
  });
  it("limits overlapping portraits to three without truncating the total count", () => {
    const city = withMapPortraits(groupCities(artists, resolve), artists, resolve)[0];
    expect(city?.count).toBe(5);
    expect(city?.portraits).toHaveLength(3);
  });
  it("synchronizes photos with the music filter and preserves existing protected URLs", () => {
    const filtered = filterRoster(artists, "DJ", "", resolve);
    const city = withMapPortraits(groupCities(filtered, resolve), filtered, resolve)[0];
    expect(city?.count).toBe(4);
    expect(city?.portraits.map((p) => p.img)).toEqual([
      "/api/public/artist-photo/artist-1", "/api/public/artist-photo/artist-2", "/api/public/artist-photo/artist-3",
    ]);
  });
});