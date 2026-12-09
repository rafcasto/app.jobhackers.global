// Location help for Explore. The scan reads a fixed set of sources (tracked companies, job boards) and the location
// filter only hides what's elsewhere afterwards — so a member in Warsaw scanning the US-heavy starter list sees "no
// roles", and a member with no location set sees mostly US roles. Two fixes live here:
//   - placeBoards(): job boards from the catalog that cover the member's places, to add as sources.
//   - placeLine(): the line AI hunt adds to the intent, so the hunt searches where the member is.

import { JOB_BOARD_CATALOG, JOB_BOARDS_MAX } from "./jobBoards";
import type { ScanFilterConfig } from "./scanFilters";

/** Place keywords (lowercase, matched as whole words) → catalog board names covering them. */
const LOCAL_BOARDS: readonly { places: readonly string[]; boards: readonly string[] }[] = [
  { places: ["poland", "polska", "warsaw", "warszawa", "krakow", "kraków", "wroclaw", "wrocław", "gdansk", "gdańsk", "poznan", "poznań", "lodz", "łódź"], boards: ["SolidJobs IT", "JustJoin.it", "NoFluffJobs", "Bulldogjob"] },
  { places: ["czechia", "czech republic", "czech", "prague", "praha", "brno"], boards: ["Jobs.cz", "Prace.cz"] },
  { places: ["indonesia", "jakarta", "bandung", "surabaya", "bali"], boards: ["Jobstreet Indonesia", "Kalibrr Indonesia", "Glints Indonesia", "Tech in Asia"] },
  { places: ["singapore", "malaysia", "kuala lumpur", "philippines", "manila", "thailand", "bangkok", "southeast asia", "sea"], boards: ["Tech in Asia"] },
  { places: ["vietnam", "viet nam", "hanoi", "ho chi minh", "saigon"], boards: ["CareerViet", "Tech in Asia"] },
  { places: ["colombia", "bogota", "bogotá", "medellin", "medellín", "cali", "barranquilla"], boards: ["Computrabajo Colombia", "Magneto365 Tecnologia", "Get on Board"] },
  { places: ["chile", "santiago", "argentina", "buenos aires", "mexico", "méxico", "cdmx", "peru", "perú", "lima", "uruguay", "montevideo", "latam", "latin america"], boards: ["Get on Board"] },
  { places: ["germany", "deutschland", "berlin", "munich", "münchen", "hamburg", "frankfurt", "cologne", "köln", "stuttgart", "dach"], boards: ["Arbeitnow", "Earlybird Venture Capital (portfolio)", "Speedinvest (portfolio)"] },
  { places: ["austria", "österreich", "vienna", "wien"], boards: ["Speedinvest (portfolio)", "Arbeitnow"] },
  { places: ["switzerland", "schweiz", "suisse", "zurich", "zürich", "geneva", "genève", "basel", "bern", "lausanne"], boards: ["joinup.ch", "b2venture (portfolio)", "Founderful (portfolio)"] },
  { places: ["portugal", "lisbon", "lisboa", "porto"], boards: ["Landing.jobs", "ITJobs"] },
  { places: ["spain", "españa", "madrid", "barcelona", "valencia", "seville", "sevilla"], boards: ["getManfred", "Landing.jobs"] },
  { places: ["denmark", "copenhagen", "sweden", "stockholm", "norway", "oslo", "finland", "helsinki", "nordics"], boards: ["The Hub"] },
  { places: ["ottawa"], boards: ["Invest Ottawa — TechJobFinder"] },
  { places: ["senegal", "sénégal", "dakar"], boards: ["Senjob"] },
  { places: ["europe", "eu", "emea"], boards: ["Landing.jobs", "Arbeitnow"] },
];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const MATCHERS = LOCAL_BOARDS.map((g) => ({ re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${g.places.map(esc).join("|")})(?![\\p{L}\\p{N}])`, "u"), boards: g.boards }));
const CATALOG_NAMES = new Map(JOB_BOARD_CATALOG.map((b) => [b.name.toLowerCase(), b.name]));

/** Every board name LOCAL_BOARDS uses (tests check each is in the catalog). */
export const LOCAL_BOARD_NAMES = [...new Set(LOCAL_BOARDS.flatMap((g) => g.boards))];

/** The places the member's location filter allows (countries, then cities); empty means "anywhere". */
export function placesOf(filters: ScanFilterConfig): string[] {
  return filters.location_filter?.allow ?? [];
}

/** Catalog boards covering these places that the member doesn't read yet, capped to what still fits in one scan. */
export function placeBoards(places: string[], current: string[]): string[] {
  const have = new Set(current.map((n) => n.trim().toLowerCase()));
  const out: string[] = [];
  for (const p of places) {
    const lower = p.toLowerCase();
    for (const m of MATCHERS) if (m.re.test(lower)) for (const b of m.boards) {
      const name = CATALOG_NAMES.get(b.toLowerCase());
      if (name && !have.has(name.toLowerCase()) && !out.includes(name)) out.push(name);
    }
  }
  return out.slice(0, Math.max(0, JOB_BOARDS_MAX - have.size));
}

/** The line AI hunt appends to the intent, so the hunt searches the member's places instead of defaulting to the US. */
export function placeLine(places: string[]): string {
  if (!places.length) return "";
  const where = places.join(", ");
  return `Location: ${where}. Search job boards and company careers pages for ${where} first. Propose roles based in ${where}, or remote roles that explicitly hire from there. Skip roles restricted to the US or any other country not listed. If a role's location is unclear, include it and say so in "why".`;
}
