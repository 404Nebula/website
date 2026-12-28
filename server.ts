import { join, normalize, resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { createHmac, createHash, randomBytes } from "node:crypto";
import { Database } from "bun:sqlite";

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = import.meta.dir;
const USER_AGENT = "SongGenreFinder/1.0";

type GenreInfo = {
  description: string;
  related: string[];
  deezer?: number;
};

// Keyed by the lower-cased genre name that the iTunes Search API returns.
const GENRES: Record<string, GenreInfo> = {
  pop: { description: "Catchy, melodic songs built around hooks, polished production and broad appeal.", related: ["Dance", "R&B/Soul", "Singer/Songwriter"], deezer: 132 },
  rock: { description: "Guitar-driven music with strong rhythm and energetic performances.", related: ["Hard Rock", "Alternative", "Metal", "Classic Rock"], deezer: 152 },
  "hard rock": { description: "Loud, heavy rock with distorted guitars and powerful drums.", related: ["Rock", "Metal", "Alternative"], deezer: 152 },
  metal: { description: "Heavy, intense music with distorted guitars, fast drums and often theatrical vocals.", related: ["Heavy Metal", "Hard Rock", "Rock"], deezer: 464 },
  "heavy metal": { description: "Heavy, intense music with distorted guitars, fast drums and powerful vocals.", related: ["Metal", "Hard Rock", "Rock"], deezer: 464 },
  alternative: { description: "Music that sits outside the mainstream, mixing rock, pop and electronic influences.", related: ["Indie Rock", "Rock", "Electronic", "Pop"], deezer: 85 },
  "indie rock": { description: "DIY-minded rock with an alternative edge.", related: ["Alternative", "Rock", "Indie Pop"], deezer: 85 },
  "indie pop": { description: "Melodic pop with a DIY, independent spirit.", related: ["Alternative", "Pop", "Indie Rock"], deezer: 85 },
  dance: { description: "Upbeat, club-ready music made for moving: four-on-the-floor beats and big drops.", related: ["Electronic", "House", "Pop"], deezer: 113 },
  electronic: { description: "Music built with synthesizers, drum machines and digital production.", related: ["Dance", "House", "Ambient"], deezer: 106 },
  house: { description: "Four-on-the-floor electronic dance music with deep basslines.", related: ["Dance", "Electronic"], deezer: 106 },
  "hip-hop/rap": { description: "Rhythmic spoken vocals over beats, from boom-bap to trap and beyond.", related: ["Rap", "Trap", "R&B/Soul"], deezer: 116 },
  rap: { description: "Rhythmic spoken vocals over beats, from boom-bap to trap and beyond.", related: ["Hip-Hop/Rap", "R&B/Soul"], deezer: 116 },
  "r&b/soul": { description: "Smooth, groove-led music with rich vocals, drawing from rhythm and blues and soul.", related: ["Soul", "Funk", "Pop"], deezer: 165 },
  soul: { description: "Emotional, groove-heavy music rooted in gospel, R&B and funk.", related: ["R&B/Soul", "Funk", "Pop"], deezer: 165 },
  funk: { description: "Danceable grooves with syncopated bass, punchy horns and rhythm guitar.", related: ["Soul", "R&B/Soul", "Dance"], deezer: 169 },
  country: { description: "Story-driven songs with roots in folk, blues and American music traditions.", related: ["Folk", "Singer/Songwriter", "Rock"] },
  "singer/songwriter": { description: "Personal, lyric-focused songs, often built around acoustic instruments.", related: ["Folk", "Pop", "Country"], deezer: 466 },
  folk: { description: "Traditional, acoustic storytelling music passed down through generations.", related: ["Singer/Songwriter", "Country", "Rock"], deezer: 466 },
  jazz: { description: "Improvisation-heavy music with swing, rich harmony and expressive playing.", related: ["Blues", "Soul", "Funk"], deezer: 129 },
  blues: { description: "Soulful music built on expressive guitar, piano and a twelve-bar feel.", related: ["Jazz", "Soul", "Rock"], deezer: 153 },
  classical: { description: "Orchestral and chamber music written in the Western classical tradition.", related: ["Soundtrack", "Jazz"], deezer: 98 },
  soundtrack: { description: "Music written for films, TV series and games, from scores to licensed songs.", related: ["Classical", "Pop", "Rock"], deezer: 173 },
  reggae: { description: "Jamaican grooves with offbeat rhythm, deep bass and laid-back vocals.", related: ["Dance", "Soul", "Folk"], deezer: 144 },
  latin: { description: "Music from Latin America and Spain with vibrant rhythms and dance grooves.", related: ["Urbano latino", "Música Mexicana", "Pop"], deezer: 197 },
  "urbano latino": { description: "Modern Latin urban music: reggaeton, Latin trap and dembow rhythms.", related: ["Latin", "Música Mexicana", "Pop"], deezer: 197 },
  "música mexicana": { description: "Regional Mexican music with horns, guitars and folk traditions.", related: ["Latin", "Urbano latino", "Pop"], deezer: 197 },
  "música tropical": { description: "Danceable Latin styles such as salsa, merengue, cumbia and bachata.", related: ["Latin", "Urbano latino", "Dance"], deezer: 197 },
  afrobeats: { description: "West African pop with bright melodies, percussion and dance grooves.", related: ["Afro-Pop", "Dance", "Pop"], deezer: 2 },
  "afro-pop": { description: "African pop music with infectious rhythms and modern production.", related: ["Afrobeats", "Dance", "Pop"], deezer: 2 },
  "k-pop": { description: "Korean pop with slick production, group choreography and genre-blending sounds.", related: ["Pop", "Dance", "Asian"], deezer: 16 },
  "j-pop": { description: "Japanese pop with bright melodies and catchy hooks.", related: ["Pop", "Asian"], deezer: 16 },
  "anime": { description: "Music from or inspired by Japanese animation, from theme songs to scores.", related: ["J-Pop", "Soundtrack"], deezer: 16 },
  asian: { description: "Pop and traditional music from across Asia.", related: ["K-Pop", "J-Pop", "Pop"], deezer: 16 },
  "dance/electronic": { description: "Electronic music made for dancing.", related: ["Dance", "Electronic", "Pop"], deezer: 113 },
  rnb: { description: "Smooth, groove-led music with rich vocals.", related: ["R&B/Soul", "Soul", "Pop"], deezer: 165 },
  punk: { description: "Fast, raw rock with a DIY spirit and plenty of attitude.", related: ["Rock", "Hard Rock", "Alternative"], deezer: 152 },
  gospel: { description: "Uplifting music rooted in Christian worship, with rich vocals and big harmonies.", related: ["R&B/Soul", "Soul", "Pop"], deezer: 165 },
  world: { description: "Traditional and modern music from cultures around the world.", related: ["Latin", "Afrobeats", "Reggae"] },
  holiday: { description: "Festive music written for the holiday season: carols, pop classics and winter songs.", related: ["Pop", "Classical", "Singer/Songwriter"] },
  christmas: { description: "Festive music written for the holiday season: carols, pop classics and winter songs.", related: ["Holiday", "Pop", "Classical"] }
};

const cache = new Map<string, { at: number; value: unknown }>();
const CACHE_MS = 15 * 60 * 1000;

function getCached<T>(key: string): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.at > CACHE_MS) {
    cache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function setCached(key: string, value: unknown) {
  if (cache.has(key)) cache.delete(key);
  if (cache.size >= 700) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

async function fetchJson(url: string, timeoutMs = 9000): Promise<any> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const err: any = new Error(`Upstream request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// Deezer reports its rate limit inside a normal response body. Retry once.
async function deezerFetch(url: string): Promise<any | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await fetchJson(url, 8000);
      if (data && !data.error) return data;
    } catch {
      // Try again once.
    }
    if (attempt === 0) await Bun.sleep(700);
  }
  return null;
}

// ---------- text matching ----------

function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function compactText(value: string): string {
  return value.replace(/\s+/g, "");
}

function tokenSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = new Set(a.split(" ").filter(Boolean));
  const B = new Set(b.split(" ").filter(Boolean));
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const token of A) if (B.has(token)) shared++;
  const dice = (2 * shared) / (A.size + B.size);
  const containment = shared / Math.min(A.size, B.size);
  return Math.max(dice, 0.65 * containment);
}

function bigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const grams = (s: string) => {
    const padded = " " + s.replace(/ /g, "") + " ";
    const map = new Map<string, number>();
    for (let i = 0; i < padded.length - 1; i++) {
      const g = padded.slice(i, i + 2);
      map.set(g, (map.get(g) || 0) + 1);
    }
    return map;
  };
  const A = grams(a);
  const B = grams(b);
  let shared = 0;
  for (const [g, n] of A) shared += Math.min(n, B.get(g) || 0);
  let totalA = 0;
  let totalB = 0;
  for (const n of A.values()) totalA += n;
  for (const n of B.values()) totalB += n;
  return totalA + totalB ? (2 * shared) / (totalA + totalB) : 0;
}

function cleanTitle(value: string): string {
  const stripped = value
    .replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ")
    .replace(/\s+[-\u2013\u2014]\s+.*$/, " ")
    .replace(/\b(feat|feat\.|ft\.?|featuring)\b.*$/i, " ");
  return normalizeText(stripped) || normalizeText(value);
}

function titleVariants(value: string): string[] {
  const out = new Set<string>();
  const add = (raw: string) => {
    const cleaned = cleanTitle(raw);
    if (cleaned) out.add(cleaned);
    const full = normalizeText(raw);
    if (full) out.add(full);
  };
  add(value);
  if (value.includes("/")) {
    for (const part of value.split("/")) {
      if (part.trim()) add(part);
    }
  }
  return [...out];
}

function titleSimilarity(wantRaw: string, candRaw: string): number {
  const w = titleVariants(wantRaw);
  const c = titleVariants(candRaw);
  if (!w.length || !c.length) return 0;
  let best = 0;
  for (const a of w) {
    for (const b of c) {
      if (!a || !b) continue;
      if (a === b || compactText(a) === compactText(b)) return 1;
      best = Math.max(best, tokenSimilarity(a, b), bigramSimilarity(a, b));
    }
  }
  return best;
}

// Build every sensible form of an artist credit: the whole string, the main
// artist, and each featured or co-credited artist on its own. This lets a search
// for "Bruno Mars" find "Mark Ronson feat. Bruno Mars".
function artistVariants(value: string): string[] {
  const out = new Set<string>();
  const add = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    out.add(t);
    const noThe = t.replace(/^the\s+/, "");
    if (noThe) out.add(noThe);
  };
  const full = normalizeText(value);
  if (!full) return [];
  add(full);
  const parts = full.split(/\b(?:feat|featuring|ft|with)\b/);
  for (const part of parts) {
    add(part);
    const segments = part.split(/\band\b|\bx\b|,|;|\//);
    for (const seg of segments) add(seg);
  }
  return [...out].filter(Boolean);
}

function artistSimilarity(wantRaw: string, candRaw: string): number {
  const wf = normalizeText(wantRaw);
  const cf = normalizeText(candRaw);
  if (!wf || !cf) return 0;
  if (wf === cf || compactText(wf) === compactText(cf)) return 1;
  const w = artistVariants(wantRaw);
  const c = artistVariants(candRaw);
  let best = 0;
  for (const a of w) {
    for (const b of c) {
      if (!a || !b) continue;
      if (a === b || compactText(a) === compactText(b)) return 1;
      best = Math.max(best, tokenSimilarity(a, b), bigramSimilarity(a, b));
    }
  }
  return best;
}

// Alternate versions (karaoke, remix, live, mixed...) should lose to the normal
// release when both match the title the user typed.
const VARIANT_WORDS =
  /\b(instrumental|karaoke|tribute|lullaby|remix|remixed|mixed|mix|live|demo|acoustic|cover|made famous|originally performed|originally sung|in the style of|8 bit|piano version|version|sped up|speed up|slowed|nightcore|reverb|extended|radio edit|edit|mashup|medley|parody|a cappella|acapella|re recorded|rerecorded|unplugged)\b/;

const TITLE_MIN = 0.74;
const ARTIST_MIN = 0.62;

// ---------- genre vocabulary ----------

const GENRE_DISPLAY: Record<string, string> = {
  pop: "Pop",
  rock: "Rock",
  "hard rock": "Hard Rock",
  metal: "Metal",
  "heavy metal": "Heavy Metal",
  alternative: "Alternative",
  "indie rock": "Indie Rock",
  "indie pop": "Indie Pop",
  dance: "Dance",
  electronic: "Electronic",
  house: "House",
  "hip-hop/rap": "Hip-Hop/Rap",
  rap: "Rap",
  "r&b/soul": "R&B/Soul",
  soul: "Soul",
  funk: "Funk",
  country: "Country",
  "singer/songwriter": "Singer/Songwriter",
  folk: "Folk",
  jazz: "Jazz",
  blues: "Blues",
  classical: "Classical",
  soundtrack: "Soundtrack",
  reggae: "Reggae",
  latin: "Latin",
  "urbano latino": "Urbano Latino",
  "música mexicana": "Música Mexicana",
  "música tropical": "Música Tropical",
  afrobeats: "Afrobeats",
  "afro-pop": "Afro-Pop",
  "k-pop": "K-Pop",
  "j-pop": "J-Pop",
  anime: "Anime",
  asian: "Asian",
  "dance/electronic": "Dance/Electronic",
  rnb: "R&B/Soul",
  punk: "Punk",
  gospel: "Gospel",
  world: "World",
  holiday: "Holiday",
  christmas: "Holiday"
};

function normalizeGenreKey(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9&/]+/g, " ")
    .trim();
}

const GENRE_INDEX = new Map<string, string>();
for (const key of Object.keys(GENRES)) {
  const nk = normalizeGenreKey(key);
  if (nk && !GENRE_INDEX.has(nk)) GENRE_INDEX.set(nk, key);
  const display = GENRE_DISPLAY[key];
  if (display) {
    const nd = normalizeGenreKey(display);
    if (nd && !GENRE_INDEX.has(nd)) GENRE_INDEX.set(nd, key);
  }
}

const GENRE_ALIASES: Record<string, string> = {
  "indie rock": "alternative",
  "indie pop": "alternative",
  christmas: "holiday",
  xmas: "holiday",
  rnb: "r&b/soul",
  "r&b": "r&b/soul",
  "rhythm and blues": "r&b/soul",
  musicals: "soundtrack",
  musical: "soundtrack",
  "tv soundtrack": "soundtrack",
  "hip hop": "hip-hop/rap",
  "hip hop rap": "hip-hop/rap",
  "rap hip hop": "hip-hop/rap",
  kpop: "k-pop",
  jpop: "j-pop",
  "afro pop": "afro-pop",
  "new age": "electronic",
  electro: "electronic",
  techno: "electronic",
  trance: "electronic",
  dubstep: "electronic",
  "dance pop": "pop",
  "synth pop": "pop",
  electropop: "pop",
  vocal: "pop",
  "easy listening": "pop",
  worldwide: "world",
  "world music": "world",
  "musica mexicana": "música mexicana",
  "regional mexican": "música mexicana",
  "musica tropical": "música tropical",
  reggaeton: "urbano latino",
  "latin trap": "urbano latino",
  "afro beats": "afrobeats",
  "afro fusion": "afrobeats",
  "afro house": "afrobeats",
  "afro soul": "afrobeats",
  amapiano: "afrobeats",
  "afro r and b": "afrobeats"
};

function genreKeyFromApple(raw: string): string {
  const n = normalizeGenreKey(raw || "");
  if (!n) return "";
  if (GENRE_ALIASES[n]) return GENRE_ALIASES[n];
  const direct = GENRE_INDEX.get(n);
  if (direct) return direct;
  // Loose fallback for compound names such as "Dance-Pop" or "Pop/Rock".
  if (/\bcountry\b/.test(n)) return "country";
  if (/\bhip hop\b|\brap\b/.test(n)) return "hip-hop/rap";
  if (/\br and b\b|\bsoul\b/.test(n)) return "r&b/soul";
  if (/\bmetal\b/.test(n)) return "metal";
  if (/\brock\b/.test(n)) return "rock";
  if (/\bpop\b/.test(n)) return "pop";
  if (/\bdance\b/.test(n)) return "dance";
  if (/\belectro/.test(n)) return "electronic";
  if (/\bjazz\b/.test(n)) return "jazz";
  if (/\bblues\b/.test(n)) return "blues";
  if (/\bfolk\b/.test(n)) return "folk";
  if (/\breggae\b/.test(n)) return "reggae";
  if (/\blatin\b/.test(n)) return "latin";
  if (/\bafro/.test(n)) return "afrobeats";
  if (/\bgospel\b/.test(n)) return "gospel";
  if (/\bpunk\b/.test(n)) return "punk";
  if (/\bsoundtrack\b/.test(n)) return "soundtrack";
  return "";
}

const DEEZER_GENRE_KEYS: Record<number, string> = {
  132: "pop",
  116: "hip-hop/rap",
  152: "rock",
  113: "dance",
  165: "r&b/soul",
  85: "alternative",
  106: "electronic",
  466: "folk",
  144: "reggae",
  129: "jazz",
  98: "classical",
  173: "soundtrack",
  464: "metal",
  169: "funk",
  2: "afrobeats",
  197: "latin",
  16: "asian",
  153: "blues",
  75: "latin",
  12: "world",
  81: "world",
  95: "world"
};

// Map a free-text genre name (Wikipedia infobox, tag, etc.) to one of our
// canonical genres. Returns null when the text is not a known genre.
function mapGenreTerm(rawTerm: string): string | null {
  const t = rawTerm
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!t || t.length > 70) return null;
  const has = (re: RegExp) => re.test(t);

  if (has(/\b(christmas|xmas|holiday|carol|carols|festive|advent)\b/)) return "holiday";
  if (has(/\b(k pop|korean pop|korean idol|korean music)\b/) || has(/\bkpop\b/)) return "k-pop";
  if (has(/\b(j pop|japanese pop|japanese idol)\b/) || has(/\bjpop\b/)) return "j-pop";
  if (has(/\banime\b/)) return "anime";
  if (has(/\b(afrobeats?|afropop|afro pop|afro fusion|afroswing|amapiano|hiplife|azonto|alte|afro house|afro r and b|afro r b|afro soul)\b/) || has(/afrobeat/)) {
    return "afrobeats";
  }
  if (has(/\b(corridos?|norteno|nortena|banda|mariachi|ranchera|sierreno|regional mexican|musica mexicana|mexican regional|grupera|tejano)\b/)) {
    return "música mexicana";
  }
  if (has(/\b(reggaeton|dembow|latin trap|perreo|urbano latino|latin urban)\b/)) return "urbano latino";
  if (has(/\b(cumbia|salsa|merengue|bachata|vallenato|tropical|mambo|cha cha cha)\b/)) return "música tropical";
  if (has(/\blatin\b/)) return "latin";
  if (has(/\b(country|bluegrass|americana|outlaw country|bro country|hick hop|western)\b/)) return "country";
  if (has(/\b(gospel|christian|worship|spiritual|church music)\b/)) return "gospel";
  if (has(/\b(r and b|rhythm and blues|rnb|soul|motown|neo soul|quiet storm|crunk and b|crunk b|hip hop soul|sophisti pop)\b/)) {
    return "r&b/soul";
  }
  if (has(/\b(hip hop|rap|trap|drill|grime|phonk|gangsta|boom bap|crunk|hyphy|mumble rap|cloud rap|snap music|hip house)\b/)) {
    return "hip-hop/rap";
  }
  if (has(/\b(reggae|dancehall|ragga|ska|rocksteady|lovers rock|dub)\b/)) return "reggae";
  if (has(/\b(metal|metalcore|thrash|deathcore|djent|grindcore|doom metal|black metal|death metal|power metal|symphonic metal)\b/)) {
    return "metal";
  }
  if (has(/\b(blues|blues rock|delta blues|electric blues|chicago blues|soul blues|swamp blues)\b/)) return "blues";
  if (has(/\b(punk|pop punk|punk rock|hardcore punk|skate punk|crust punk|street punk)\b/)) return "punk";
  if (has(/\b(alternative|alt rock|grunge|emo|shoegaze|britpop|brit pop|new wave|post punk|post rock|indie rock|indie pop|noise rock|krautrock|screamo|dream pop|math rock|space rock|madchester|jangle pop)\b/)) {
    return "alternative";
  }
  if (has(/\b(hard rock|heavy rock)\b/)) return "hard rock";
  if (has(/\b(funk|boogie|disco|minneapolis sound|p funk)\b/)) return "funk";
  if (has(/\bpop\b/) || has(/\b(electropop|synthpop|dancepop|power pop|bubblegum|art pop|baroque pop|indie pop|twee pop|chamber pop|sunshine pop|orchestral pop)\b/) || has(/pop/)) {
    return "pop";
  }
  if (has(/\brock\b/)) return "rock";
  if (has(/\bfolk\b/)) return "folk";
  if (has(/\b(jazz|bebop|bop|swing|big band|ragtime|gypsy jazz|smooth jazz|acid jazz|free jazz|jazz fusion)\b/)) return "jazz";
  if (has(/\b(classical|baroque|romantic|romanticism|impressionism|impressionist|opera|operas|operatic|orchestral|orchestra|symphony|symphonic|concerto|sonata|chamber music|choral|medieval|renaissance|gregorian chant|art music|liturgical)\b/)) {
    return "classical";
  }
  if (has(/\b(film score|film scores|soundtrack|original score|score|musical|musicals|show tune|show tunes|video game music|film music|television music)\b/)) {
    return "soundtrack";
  }
  if (has(/\bsinger songwriter\b/) || has(/\bsinger-songwriter\b/)) return "singer/songwriter";
  if (has(/\b(world music|worldbeat|world fusion|arabic|middle eastern|indian classical|bollywood|celtic|irish folk|polka|klezmer|flamenco|fado|enka|mandopop|cantopop|city pop|african music)\b/)) {
    return "world";
  }
  if (has(/\b(dance|dance music|house|deep house|tech house|progressive house|electro house|french house|acid house|techno|trance|edm|electronic dance|drum and bass|drum n bass|dnb|jungle|dubstep|breakbeat|uk garage|speed garage|garage|hardstyle|hardcore|big beat|jersey club|club music|eurodance)\b/)) {
    return "dance";
  }
  if (has(/\b(electronic|electronica|electro|ambient|synthwave|downtempo|trip hop|idm|chillwave|glitch|folktronica|experimental|industrial)\b/)) {
    return "electronic";
  }
  return null;
}

function genreInfoFor(key: string): { name: string; description: string; related: string[]; deezer?: number } {
  const info = GENRES[key];
  if (info) {
    return {
      name: GENRE_DISPLAY[key] || key,
      description: info.description,
      related: info.related,
      deezer: info.deezer
    };
  }
  return {
    name: "Music",
    description: "We could not confirm a specific genre for this song, so these picks come from artists with a similar sound.",
    related: []
  };
}

// ---------- Wikipedia genres ----------

const WIKI_UA = "SongGenreFinder/1.0 (song and genre lookup)";

let wikiNextAt = 0;
let wikiBlockedUntil = 0;

async function wikiFetch(url: string, accept: string): Promise<{ ok: boolean; text: string }> {
  if (Date.now() < wikiBlockedUntil) return { ok: false, text: "" };
  for (let attempt = 0; attempt < 2; attempt++) {
    const now = Date.now();
    if (wikiNextAt > now) await Bun.sleep(Math.min(wikiNextAt - now, 1000));
    wikiNextAt = Date.now() + 350;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": WIKI_UA, Accept: accept },
        signal: AbortSignal.timeout(7000)
      });
      if (res.ok) return { ok: true, text: await res.text() };
      const rateLimited = res.status === 429;
      const retryable =
        rateLimited || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504;
      if (!retryable) return { ok: true, text: "" };
      if (rateLimited) wikiBlockedUntil = Date.now() + 20000;
      if (attempt === 1) return { ok: false, text: "" };
      await Bun.sleep(rateLimited ? 1200 : 800);
    } catch {
      if (attempt === 1) return { ok: false, text: "" };
      await Bun.sleep(800);
    }
  }
  return { ok: false, text: "" };
}

async function wikiSearchPages(query: string): Promise<{ ok: boolean; pages: { key: string; title: string }[] }> {
  const cacheKey = `wiki:search:${query.toLowerCase()}`;
  const cached = getCached<{ key: string; title: string }[]>(cacheKey);
  if (cached) return { ok: true, pages: cached };
  const res = await wikiFetch(
    "https://en.wikipedia.org/w/rest.php/v1/search/page?limit=5&q=" + encodeURIComponent(query),
    "application/json"
  );
  if (!res.ok) return { ok: false, pages: [] };
  let data: any = null;
  try {
    data = JSON.parse(res.text);
  } catch {
    data = null;
  }
  const pages = (Array.isArray(data?.pages) ? data.pages : [])
    .map((p: any) => ({ key: String(p.key || ""), title: String(p.title || "") }))
    .filter((p: any) => p.key && p.title);
  setCached(cacheKey, pages);
  return { ok: true, pages };
}

// Fetch the wikitext of several candidate pages in one request.
async function wikiPagesContent(keys: string[]): Promise<{ ok: boolean; pages: Record<string, string> }> {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length) return { ok: true, pages: {} };
  const cacheKey = `wiki:content:${unique.join("|").toLowerCase()}`;
  const cached = getCached<Record<string, string>>(cacheKey);
  if (cached) return { ok: true, pages: cached };
  const titles = unique.map((k) => k.replace(/_/g, " "));
  const url =
    "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvslots=main&rvprop=content&format=json&formatversion=2&redirects=1&titles=" +
    encodeURIComponent(titles.join("|"));
  const res = await wikiFetch(url, "application/json");
  if (!res.ok) return { ok: false, pages: {} };
  let data: any = null;
  try {
    data = JSON.parse(res.text);
  } catch {
    data = null;
  }
  const out: Record<string, string> = {};
  const byTitle = new Map<string, string>();
  for (const page of data?.query?.pages || []) {
    const title = String(page.title || "");
    const rev = page?.revisions?.[0];
    const content = rev?.slots?.main?.content ?? rev?.content ?? "";
    if (title && typeof content === "string" && content) byTitle.set(title, content);
  }
  const redirects: Record<string, string> = {};
  for (const r of data?.query?.redirects || []) redirects[String(r.from)] = String(r.to);
  const normalized: Record<string, string> = {};
  for (const n of data?.query?.normalized || []) normalized[String(n.from)] = String(n.to);
  for (const key of unique) {
    const plain = key.replace(/_/g, " ");
    let title = normalized[plain] || plain;
    if (redirects[title]) title = redirects[title];
    const content = byTitle.get(title) || byTitle.get(plain) || "";
    if (content) out[key] = content;
  }
  if (Object.keys(out).length) setCached(cacheKey, out);
  return { ok: true, pages: out };
}

function titleListedInRaw(title: string, raw: string): boolean {
  const t = title.trim();
  if (!t) return false;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(
    `["\u201c\u2018']${esc}["\u201d\u2019']|\\|\\s*title\\d+\\s*=\\s*${esc}\\b|\\|\\s*${esc}\\s*=`,
    "i"
  );
  return re.test(raw);
}

function wikiInfoboxScope(raw: string): string {
  const start = raw.search(/\{\{\s*infobox/i);
  if (start < 0) return "";
  return raw.slice(start, start + 12000);
}

function extractInfoboxField(scope: string, field: string): string {
  const re = new RegExp(`\\|\\s*${field}\\s*=\\s*([^\\n]*(?:\\n(?!\\s*(?:\\||\\}\\}))[^\\n]*)*)`, "i");
  const m = scope.match(re);
  return m ? m[1].trim() : "";
}

function cleanWikiText(value: string): string {
  return value
    .replace(/<ref[^>]*\/>/gi, " ")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\{\{/g, " | ")
    .replace(/\}\}/g, " ")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/<br\s*\/?>/gi, ", ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function looksClassicalArticle(raw: string): boolean {
  const categories = raw.match(/\[\[Category:[^\]]+\]\]/gi) || [];
  const names = categories.map((c) =>
    c
      .replace(/^\[\[Category:/i, "")
      .replace(/\]\]$/, "")
      .toLowerCase()
  );
  // People, bands, labels and recordings are not classical compositions.
  if (
    names.some((c) =>
      /(musical (groups|ensembles|quartets|quintets|trios|duos|sextets|collectives)|bands|musicians|singers|rappers|record producers|record labels|musical artists|supergroups|people from|film music|film scores?|film themes?|film theme songs|television music|television themes?|video game music|soundtrack)/.test(
        c
      )
    )
  ) {
    return false;
  }
  return names.some((c) =>
    /(compositions?|classical music|operas?|operettas?|symphonies|concertos?|sonatas?|string quartets|ballets?|chamber music|cantatas?|oratorios?|preludes?|fugues?|etudes?|études?|nocturnes?|waltzes|bagatelles|masses|requiems|lieder|choral music|orchestral music|incidental music)/.test(
      c
    )
  );
}

function looksSoundtrackArticle(raw: string): boolean {
  const categories = raw.match(/\[\[Category:[^\]]+\]\]/gi) || [];
  const names = categories.map((c) =>
    c
      .replace(/^\[\[Category:/i, "")
      .replace(/\]\]$/, "")
      .toLowerCase()
  );
  if (
    names.some((c) =>
      /(musical (groups|ensembles|quartets|quintets|trios|duos|sextets|collectives)|bands|musicians|singers|rappers|record producers|record labels|musical artists|supergroups|people from)/.test(
        c
      )
    )
  ) {
    return false;
  }
  return names.some((c) =>
    /(film music|film scores?|film themes?|film theme songs|television music|television themes?|television scores?|video game music|video game soundtracks?|soundtracks?|film soundtracks?|music of .* films|music from .* films|music of .* television)/.test(
      c
    )
  );
}

const WIKI_TERM_WEIGHTS = [1.15, 0.65, 0.45, 0.32, 0.25, 0.2, 0.18, 0.16];

function wikiGenreVotes(genreField: string, pageWeight: number, raw: string, pageIsArtist: boolean): { key: string; weight: number }[] {
  const terms = genreField
    .split(/[|,;*]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const perKey = new Map<string, number>();
  const order: string[] = [];
  let idx = 0;
  const addKey = (key: string, weight: number) => {
    if (!GENRES[key] || weight <= 0) return;
    if (!perKey.has(key)) {
      perKey.set(key, weight);
      order.push(key);
    } else {
      perKey.set(key, (perKey.get(key) || 0) + weight);
    }
  };
  for (const term of terms) {
    const key = mapGenreTerm(term);
    if (!key) continue;
    const w = (WIKI_TERM_WEIGHTS[Math.min(idx, WIKI_TERM_WEIGHTS.length - 1)] || 0.15) * pageWeight;
    idx++;
    if (!perKey.has(key)) addKey(key, w);
    else addKey(key, w * 0.3);
  }
  if (!pageIsArtist && raw) {
    const lead = raw.slice(0, 8000);
    const topKey = order[0] || "";
    const popish = ["pop", "dance", "electronic", "hip-hop/rap", "r&b/soul", "asian", "house", "dance/electronic", "funk"].includes(topKey) || !topKey;
    const hasKPop = /\bk[- ]?pop\b/i.test(lead);
    const hasJPop = /\bj[- ]?pop\b/i.test(lead);
    if ((hasKPop || (/\bsouth korean\b/i.test(lead) && popish)) && topKey !== "k-pop") {
      addKey("k-pop", (hasKPop ? 1.55 : 1.2) * pageWeight);
    }
    if ((hasJPop || (/\bjapanese\b/i.test(lead) && popish)) && topKey !== "j-pop") {
      addKey("j-pop", (hasJPop ? 1.55 : 1.2) * pageWeight);
    }
  }
  return order.map((key) => ({ key, weight: perKey.get(key) || 0 }));
}

type WikiLookup = {
  votes: { key: string; weight: number }[];
  artistConfirmed: boolean;
  pageArtist?: string;
  ok: boolean;
};

async function wikipediaSongGenres(title: string, artist: string): Promise<WikiLookup> {
  const cacheKey = `wiki:song:${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cached = getCached<WikiLookup>(cacheKey);
  if (cached) return cached;

  const search = await wikiSearchPages(`${title} ${artist} song`);
  if (!search.ok) {
    if (process.env.DEBUG_ANALYZE) console.error(`[wiki] ${title} search FAILED`);
    return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  }
  if (!search.pages.length) {
    if (process.env.DEBUG_ANALYZE) console.error(`[wiki] ${title} no pages`);
    const empty: WikiLookup = { votes: [], artistConfirmed: false, pageArtist: "", ok: true };
    setCached(cacheKey, empty);
    return empty;
  }

  const wantTitleNorm = cleanTitle(title);
  const wantArtistVariants = artistVariants(artist).filter((v) => v.length >= 4);
  let result: WikiLookup | null = null;
  const pages = search.pages.slice(0, 4);
  const contentRes = await wikiPagesContent(pages.map((pg) => pg.key));
  if (!contentRes.ok) {
    if (process.env.DEBUG_ANALYZE) console.error(`[wiki] ${title} content FAILED`);
    return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  }
  const hadFailure = false;

  for (const page of pages) {
    const raw = contentRes.pages[page.key] || "";
    if (!raw) continue;
    const pageTitleNorm = normalizeText(page.title.replace(/\s*\([^)]*\)\s*/g, " "));
    const isTitleMatch = titleSimilarity(title, pageTitleNorm) >= 0.75;
    const isArtistPage = !isTitleMatch && artistSimilarity(artist, pageTitleNorm) >= 0.85;
    const rawHead = raw.slice(0, 30000);
    const rawHeadNorm = normalizeText(rawHead);
    const mentionsArtist = wantArtistVariants.some((v) => rawHeadNorm.includes(v));
    const mentionsTitle = wantTitleNorm.length >= 3 && rawHeadNorm.includes(wantTitleNorm);
    const scope = wikiInfoboxScope(raw);
    const genreField = scope ? cleanWikiText(extractInfoboxField(scope, "genre")) : "";
    const artistField = scope ? cleanWikiText(extractInfoboxField(scope, "artist")) : "";
    const isAlbumKey = /\((?:album|soundtrack|ep|mixtape|compilation)[^)]*\)/i.test(page.key);
    const isArtistInfobox = /\{\{\s*Infobox musical artist/i.test(rawHead);
    const artistMatchesField = artistField ? artistSimilarity(artist, artistField) >= 0.6 : false;
    if (process.env.DEBUG_ANALYZE) {
      console.error(
        `  [wiki page] ${page.key} titleMatch=${isTitleMatch} artistPage=${isArtistPage} artist=${mentionsArtist || artistMatchesField} albumKey=${isAlbumKey} genre=${JSON.stringify(genreField.slice(0, 90))} artistField=${JSON.stringify(artistField.slice(0, 50))}`
      );
    }

    if (isTitleMatch && (mentionsArtist || artistMatchesField)) {
      const pageWeight = isAlbumKey ? 0.7 : 1.0;
      let votes: { key: string; weight: number }[] = [];
      if (genreField) votes = wikiGenreVotes(genreField, pageWeight, raw, false);
      // Some pieces have no infobox genre. Film, TV and game music categories
      // point to Soundtrack. Classical composition categories point to Classical.
      if (!votes.length && !isArtistInfobox) {
        if (looksSoundtrackArticle(raw)) {
          votes = [{ key: "soundtrack", weight: 1.5 * pageWeight }];
        } else if (looksClassicalArticle(raw)) {
          votes = [{ key: "classical", weight: 1.5 * pageWeight }];
        }
      }
      if (votes.length) {
        result = {
          votes,
          artistConfirmed: mentionsArtist || artistMatchesField,
          pageArtist: artistField || "",
          ok: true
        };
        break;
      }
    }

    // Album/soundtrack pages list the track and give the release's genre.
    if (isAlbumKey && !isTitleMatch && mentionsArtist && genreField && titleListedInRaw(title, raw)) {
      const votes = wikiGenreVotes(genreField, 0.8, raw, false);
      if (votes.length) {
        result = { votes, artistConfirmed: false, pageArtist: artistField || "", ok: true };
        break;
      }
    }

    // Artist pages are recognized by their infobox too, so a small typo in the
    // artist name still finds the band (for example "Nickleback").
    if (isArtistPage || (isArtistInfobox && !isTitleMatch && (mentionsArtist || artistMatchesField))) {
      if (genreField) {
        const votes = wikiGenreVotes(genreField, 0.55, raw, true);
        if (votes.length) {
          result = { votes, artistConfirmed: false, pageArtist: artistField || "", ok: true };
          break;
        }
      }
    }

    // Classical composition articles often have a different page title (for
    // example "Suite bergamasque" for "Clair de lune").
    if (!isTitleMatch && !isArtistPage && !isArtistInfobox && mentionsTitle && mentionsArtist && looksClassicalArticle(raw)) {
      result = { votes: [{ key: "classical", weight: 1.5 }], artistConfirmed: false, pageArtist: "", ok: true };
      break;
    }
  }

  if (process.env.DEBUG_ANALYZE) {
    console.error(`[wiki] ${title} searchOk=${search.ok} pages=${search.pages.map((p) => p.key).join(", ")} hadFailure=${hadFailure} result=${result ? JSON.stringify(result.votes) : "none"}`);
  }
  if (!result && hadFailure) return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  result = result || { votes: [], artistConfirmed: false, pageArtist: "", ok: true };
  setCached(cacheKey, result);
  return result;
}

// ---------- Deezer ----------

type DzTrack = {
  id: number;
  title?: string;
  title_short?: string;
  preview?: string;
  link?: string;
  artist?: { id?: number; name?: string };
  album?: { id?: number; title?: string; cover_big?: string; cover_xl?: string; cover_medium?: string; cover?: string };
};

async function deezerSearchTracks(query: string, limit = 25): Promise<DzTrack[]> {
  const cacheKey = `dz:search:${limit}:${query.toLowerCase()}`;
  const cached = getCached<DzTrack[]>(cacheKey);
  if (cached) return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/search/track?q=${encodeURIComponent(query)}&limit=${limit}`);
    const list: DzTrack[] = Array.isArray(data?.data)
      ? data.data.filter((t: any) => t && t.id && t.title && t.artist?.name)
      : [];
    if (list.length) setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

async function deezerArtists(query: string): Promise<{ id: number; name: string }[]> {
  const cacheKey = `dz:artists:${query.toLowerCase()}`;
  const cached = getCached<{ id: number; name: string }[]>(cacheKey);
  if (cached) return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=5`);
    const list = (Array.isArray(data?.data) ? data.data : [])
      .map((a: any) => ({ id: Number(a.id), name: String(a.name || "") }))
      .filter((a: any) => a.id && a.name);
    if (list.length) setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

async function deezerArtistTop(id: number): Promise<DzTrack[]> {
  const cacheKey = `dz:top:${id}`;
  const cached = getCached<DzTrack[]>(cacheKey);
  if (cached) return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/top?limit=100`);
    const list: DzTrack[] = Array.isArray(data?.data) ? data.data : [];
    if (list.length) setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

type DeezerAlbumInfo = {
  id: number;
  title: string;
  genreKey?: string;
  releaseDate: string;
  artwork: string;
  upc: string;
};

async function deezerAlbumInfo(id: number): Promise<DeezerAlbumInfo | null> {
  const cacheKey = `dz:album:${id}`;
  const cached = getCached<DeezerAlbumInfo | null>(cacheKey);
  if (cached !== undefined) return cached;
  try {
    const d = await deezerFetch(`https://api.deezer.com/album/${id}`);
    if (!d || d.error || !d.id) {
      setCached(cacheKey, null);
      return null;
    }
    const genreId = d.genres?.data?.[0]?.id ?? d.genre_id;
    const info: DeezerAlbumInfo = {
      id: Number(d.id),
      title: String(d.title || ""),
      genreKey: typeof genreId === "number" && genreId >= 0 ? DEEZER_GENRE_KEYS[genreId] : undefined,
      releaseDate: typeof d.release_date === "string" ? d.release_date.slice(0, 4) : "",
      artwork: String(d.cover_big || d.cover_xl || d.cover_medium || ""),
      upc: typeof d.upc === "string" ? d.upc : ""
    };
    setCached(cacheKey, info);
    return info;
  } catch {
    return null;
  }
}

async function deezerArtistAlbumTracks(id: number): Promise<DzTrack[]> {
  const cacheKey = `dz:catalogue:${id}`;
  const cached = getCached<DzTrack[]>(cacheKey);
  if (cached) return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/albums?limit=30`);
    const albums: any[] = (Array.isArray(data?.data) ? data.data : []).slice(0, 8);
    const batches = await Promise.all(
      albums.map(async (a: any) => {
        try {
          const info = await deezerAlbumInfo(Number(a.id));
          const tl = await deezerFetch(`https://api.deezer.com/album/${a.id}/tracks?limit=100`);
          const list: DzTrack[] = Array.isArray(tl?.data) ? tl.data : [];
          return list.map((t: any) => ({
            ...t,
            album: {
              id: Number(a.id),
              title: String(a.title || info?.title || ""),
              cover_big: info?.artwork || "",
              cover_medium: info?.artwork || ""
            }
          })) as DzTrack[];
        } catch {
          return [] as DzTrack[];
        }
      })
    );
    const tracks = batches.flat().filter((t) => t && t.id && t.title && t.artist?.name);
    if (tracks.length) setCached(cacheKey, tracks);
    return tracks;
  } catch {
    return [];
  }
}

async function deezerRelatedArtists(id: number): Promise<{ id: number; name: string }[]> {
  const cacheKey = `dz:related:${id}`;
  const cached = getCached<{ id: number; name: string }[]>(cacheKey);
  if (cached) return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/related?limit=10`);
    const list = (Array.isArray(data?.data) ? data.data : [])
      .map((a: any) => ({ id: Number(a.id), name: String(a.name || "") }))
      .filter((a: any) => a.id && a.name);
    if (list.length) setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}

type Recommendation = {
  title: string;
  artist: string;
  album: string;
  artwork: string;
  preview: string;
  link: string;
};

function deezerTrackToRecommendation(t: DzTrack): Recommendation {
  const album: any = t.album || {};
  return {
    title: String(t.title_short || t.title || ""),
    artist: String(t.artist?.name || ""),
    album: String(album.title || ""),
    artwork: String(album.cover_big || album.cover_xl || album.cover_medium || album.cover || ""),
    preview: String(t.preview || ""),
    link: String(t.link || (t.id ? `https://www.deezer.com/track/${t.id}` : ""))
  };
}

async function deezerChart(genreId: number): Promise<Recommendation[]> {
  const cacheKey = `dz:chart:${genreId}`;
  const cached = getCached<Recommendation[]>(cacheKey);
  if (cached) return cached;
  const data = await deezerFetch(`https://api.deezer.com/chart/${genreId}/tracks?limit=100`);
  if (!data) return [];
  const tracks: any[] = Array.isArray(data?.data) ? data.data : [];
  const list: Recommendation[] = tracks
    .filter((t) => t && t.id && t.title && t.artist?.name)
    .map((t) => deezerTrackToRecommendation(t as DzTrack));
  setCached(cacheKey, list);
  return list;
}

// ---------- iTunes ----------

type ItunesTrack = {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  trackId?: number;
};

function bigArtwork(url?: string): string {
  return (url || "").replace("100x100bb", "600x600bb");
}

// Apple blocks the search endpoint for a while after too many requests. When
// that happens, skip it and use the other sources instead of failing.
let itunesBlockedUntil = 0;

async function itunesJson(url: string): Promise<any | null> {
  if (Date.now() < itunesBlockedUntil) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (res.status === 403 || res.status === 429) {
      itunesBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// The search endpoint can be rate limited while the lookup endpoint still works.
// Deezer albums have a UPC, so we can look up the same album on Apple Music and
// read Apple's genre for the track.
let itunesLookupBlockedUntil = 0;

async function itunesLookupJson(url: string): Promise<any | null> {
  if (Date.now() < itunesLookupBlockedUntil) return null;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    });
    if (res.status === 403 || res.status === 429) {
      itunesLookupBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function itunesAlbumTracksByUpc(upc: string): Promise<ItunesTrack[]> {
  const clean = String(upc || "").replace(/[^0-9]/g, "");
  if (!clean) return [];
  const cacheKey = `itunes:upc:${clean}`;
  const cached = getCached<ItunesTrack[]>(cacheKey);
  if (cached) return cached;
  const data = await itunesLookupJson(
    `https://itunes.apple.com/lookup?upc=${encodeURIComponent(clean)}&entity=song&limit=200&country=US`
  );
  if (!data) return [];
  const list: ItunesTrack[] = (Array.isArray(data.results) ? data.results : []).filter(
    (r: any) => r && r.wrapperType === "track" && r.trackName && r.artistName
  );
  if (list.length) setCached(cacheKey, list);
  return list;
}

async function searchItunes(title: string, artist: string): Promise<ItunesTrack[]> {
  const term = `${title} ${artist}`.trim();
  const cacheKey = `itunes:search:${term.toLowerCase()}`;
  const cached = getCached<ItunesTrack[]>(cacheKey);
  if (cached) return cached;
  const data = await itunesJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&limit=25&country=US`
  );
  if (!data) return [];
  const results: ItunesTrack[] = Array.isArray(data.results) ? data.results : [];
  if (results.length) setCached(cacheKey, results);
  return results;
}

// Fallback for songs the plain search misses: look through the artist's catalogue.
async function searchItunesArtistSongs(artist: string): Promise<ItunesTrack[]> {
  const cacheKey = `itunes:artist:${artist.toLowerCase()}`;
  const cached = getCached<ItunesTrack[]>(cacheKey);
  if (cached) return cached;
  if (Date.now() < itunesBlockedUntil) return [];
  const data = await itunesJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=musicArtist&limit=5&country=US`
  );
  if (!data) return [];
  const artists: any[] = Array.isArray(data.results) ? data.results : [];
  const ids = artists
    .filter((a) => a.artistId && artistSimilarity(artist, a.artistName || "") >= 0.75)
    .slice(0, 3)
    .map((a) => a.artistId);
  const tracks: ItunesTrack[] = [];
  for (const id of ids) {
    const lookup = await itunesJson(`https://itunes.apple.com/lookup?id=${id}&entity=song&limit=200&country=US`);
    if (!lookup) continue;
    const list: ItunesTrack[] = Array.isArray(lookup.results) ? lookup.results : [];
    for (const t of list) if (t.trackName && t.artistName) tracks.push(t);
  }
  if (tracks.length) setCached(cacheKey, tracks);
  return tracks;
}

function genreFamilyKeys(key: string): string[] {
  switch (key) {
    case "r&b/soul":
      return ["r&b/soul", "soul", "rnb"];
    case "alternative":
      return ["alternative", "indie rock", "indie pop"];
    case "dance":
      return ["dance", "dance/electronic", "house"];
    case "electronic":
      return ["electronic", "dance/electronic", "house"];
    case "hip-hop/rap":
      return ["hip-hop/rap", "rap"];
    case "rock":
      return ["rock", "hard rock"];
    case "hard rock":
      return ["hard rock", "rock"];
    case "metal":
      return ["metal", "heavy metal"];
    case "heavy metal":
      return ["heavy metal", "metal"];
    case "holiday":
      return ["holiday", "christmas"];
    case "afrobeats":
      return ["afrobeats", "afro-pop"];
    default:
      return [key];
  }
}

async function itunesGenreRecommendations(genreKey: string, fallbackName: string): Promise<Recommendation[]> {
  const cacheKey = `itunes:genre:${genreKey}`;
  let results = getCached<ItunesTrack[]>(cacheKey);
  if (!results) {
    if (Date.now() < itunesBlockedUntil) return [];
    const term = genreKey === "holiday" ? "christmas songs" : fallbackName;
    const data = await itunesJson(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&limit=50&country=US`
    );
    if (!data) return [];
    results = Array.isArray(data.results) ? data.results : [];
    if (!results.length) return [];
    setCached(cacheKey, results);
  }
  const accepted = genreFamilyKeys(genreKey);
  const out: Recommendation[] = [];
  for (const t of results || []) {
    if (!t.trackName || !t.artistName) continue;
    const key = genreKeyFromApple(t.primaryGenreName || "");
    if (!accepted.includes(key)) continue;
    out.push({
      title: t.trackName,
      artist: t.artistName,
      album: t.collectionName || "",
      artwork: bigArtwork(t.artworkUrl100),
      preview: t.previewUrl || "",
      link: t.trackViewUrl || ""
    });
  }
  return out;
}

// ---------- recommendations ----------

// Holiday songs dominate the charts in December. Keep them out of ordinary genre lists.
const HOLIDAY_TITLE =
  /(christmas|xmas|santa|saint nick|jingle|mistletoe|noel|navidad|sleigh|reindeer|wonderland|silent night|holy night|feliz|hanukkah|rudolph|frosty|drummer boy|merry|new year|let it snow|cold outside|most wonderful time|joy to the world|come all ye|o come|hark|away in a manger|deck the halls|we wish you|angels we have|good king|god rest|o little town|jolly|ho ho|underneath the tree|winter song|baby it)/;

function dedupeRecommendations(
  list: Recommendation[],
  excludeArtist: string,
  excludeTitle: string,
  genreKey: string
): Recommendation[] {
  const seen = new Set<string>();
  const perArtist = new Map<string, number>();
  const out: Recommendation[] = [];
  const allowHoliday = genreKey === "holiday" || genreKey === "christmas";
  for (const r of list) {
    if (!r.title || !r.artist) continue;
    if (!allowHoliday && HOLIDAY_TITLE.test(normalizeText(r.title))) continue;
    const key = `${normalizeText(r.title)}|${normalizeText(r.artist)}`;
    if (seen.has(key)) continue;
    if (titleSimilarity(excludeTitle, r.title) >= 0.7 && artistSimilarity(excludeArtist, r.artist) >= 0.5) continue;
    if (titleSimilarity(excludeTitle, r.title) >= 0.9) continue;
    const artistKey = normalizeText(r.artist).replace(/^the\s+/, "");
    const count = perArtist.get(artistKey) || 0;
    if (count >= 2) continue;
    perArtist.set(artistKey, count + 1);
    seen.add(key);
    out.push(r);
  }
  return out;
}

async function deezerRelatedRecommendations(artistIds: number[], exclude: { title: string; artist: string }): Promise<Recommendation[]> {
  if (!artistIds.length) return [];
  const relLists = await Promise.all(artistIds.slice(0, 2).map((id) => deezerRelatedArtists(id)));
  const seenIds = new Set<number>(artistIds);
  const artists: { id: number; name: string }[] = [];
  for (const list of relLists) {
    for (const a of list) {
      if (seenIds.has(a.id)) continue;
      seenIds.add(a.id);
      artists.push(a);
      if (artists.length >= 10) break;
    }
    if (artists.length >= 10) break;
  }
  const selected = artists.slice(0, 8);
  const topLists = await Promise.all(selected.map((a) => deezerArtistTop(a.id)));
  const out: Recommendation[] = [];
  for (const list of topLists) {
    for (const t of list.slice(0, 12)) {
      const rec = deezerTrackToRecommendation(t);
      if (rec.title && rec.artist) out.push(rec);
    }
  }
  return out;
}

async function deezerHolidayRecommendations(): Promise<Recommendation[]> {
  const tracks = await deezerSearchTracks("christmas songs", 50);
  const positive =
    /(christmas|xmas|santa|jingle|mistletoe|noel|navidad|sleigh|reindeer|wonderland|silent night|holy night|feliz|rudolph|frosty|drummer boy|merry|let it snow|winter wonderland|holly|jolly|ho ho|snow)/;
  return tracks
    .filter((t) => positive.test(normalizeText(String(t.title || ""))))
    .map((t) => deezerTrackToRecommendation(t));
}

// ---------- main lookup ----------

function titleArtistCredits(title: string): string {
  const m = title.match(/\b(?:feat\.?|ft\.?|featuring|with)\s+([^\(\)\[\]]+)/i);
  if (!m) return "";
  return m[1].replace(/\s*[-\u2013\u2014].*$/, "").trim();
}

type Candidate = {
  source: "itunes" | "deezer";
  id: number;
  title: string;
  artist: string;
  album: string;
  artwork: string;
  preview: string;
  link: string;
  releaseDate: string;
  itunesGenre?: string;
  appleGenre?: string;
  deezerAlbumId?: number;
  deezerArtistId?: number;
  titleSim: number;
  artistSim: number;
  base: number;
  score: number;
  variant: boolean;
  creditOnly: boolean;
  creditMatch: boolean;
  accepted: boolean;
};

function makeItunesCandidate(t: ItunesTrack): Candidate {
  return {
    source: "itunes",
    id: Number(t.trackId) || 0,
    title: String(t.trackName || "").trim(),
    artist: String(t.artistName || "").trim(),
    album: String(t.collectionName || "").trim(),
    artwork: bigArtwork(t.artworkUrl100),
    preview: String(t.previewUrl || ""),
    link: String(t.trackViewUrl || ""),
    releaseDate: t.releaseDate ? String(t.releaseDate).slice(0, 4) : "",
    itunesGenre: String(t.primaryGenreName || "").trim(),
    titleSim: 0,
    artistSim: 0,
    base: 0,
    score: 0,
    variant: false,
    creditOnly: false,
    creditMatch: false,
    accepted: false
  };
}

function makeDeezerCandidate(t: DzTrack): Candidate {
  const album: any = t.album || {};
  return {
    source: "deezer",
    id: Number(t.id) || 0,
    title: String(t.title || "").trim(),
    artist: String(t.artist?.name || "").trim(),
    album: String(album.title || "").trim(),
    artwork: String(album.cover_big || album.cover_xl || album.cover_medium || album.cover || ""),
    preview: String(t.preview || ""),
    link: String(t.link || (t.id ? `https://www.deezer.com/track/${t.id}` : "")),
    releaseDate: "",
    deezerAlbumId: album.id ? Number(album.id) : undefined,
    deezerArtistId: t.artist?.id ? Number(t.artist.id) : undefined,
    titleSim: 0,
    artistSim: 0,
    base: 0,
    score: 0,
    variant: false,
    creditOnly: false,
    creditMatch: false,
    accepted: false
  };
}

async function handleAnalyze(title: string, artist: string) {
  const analysisKey = `analyze:${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cachedResult = getCached<any>(analysisKey);
  if (cachedResult) return cachedResult;

  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  let bestSuggestion: { label: string; score: number; titleSim: number } | null = null;

  const consider = (c: Candidate) => {
    if (!c.title || !c.artist) return;
    const key = `${c.source}:${c.id || c.title + "|" + c.artist}`;
    if (seen.has(key)) return;
    seen.add(key);
    c.titleSim = titleSimilarity(title, c.title);
    c.artistSim = artistSimilarity(artist, c.artist);
    // Is the wanted artist the lead artist, or only a guest on someone else's
    // version (for example "Jolene (feat. Dolly Parton)" by Pentatonix)?
    const leadArtist = c.artist
      .split(/\s*(?:,|&|;|\+| x | × | feat\.? | ft\.? | featuring | with | and )\s*/i)[0]
      .trim();
    const leadSim = leadArtist ? artistSimilarity(artist, leadArtist) : c.artistSim;
    let creditOnly = false;
    let creditMatch = false;
    const credit = titleArtistCredits(c.title);
    if (credit) {
      const creditSim = artistSimilarity(artist, credit);
      if (creditSim > c.artistSim) {
        c.artistSim = creditSim;
        creditOnly = leadSim < ARTIST_MIN;
      }
      creditMatch = creditSim >= 0.75;
    } else if (leadSim < ARTIST_MIN && c.artistSim >= ARTIST_MIN) {
      creditOnly = true;
    }
    c.creditOnly = creditOnly;
    c.creditMatch = creditMatch;
    c.base = c.titleSim * 0.6 + c.artistSim * 0.4;
    const titleNorm = normalizeText(c.title);
    const wantNorm = normalizeText(title);
    const junkWords = /\b(karaoke|tribute|made famous|made popular|originally performed|originally sung|in the style of|cover band|instrumental|cover)\b/;
    const junkInTitle = titleNorm.match(junkWords);
    const junkInArtist = normalizeText(c.artist).match(junkWords);
    const isJunk =
      (!!junkInTitle && !wantNorm.includes(junkInTitle[1])) ||
      (!!junkInArtist && !wantNorm.includes(junkInArtist[1]));
    const m = titleNorm.match(VARIANT_WORDS);
    let penalty = 1;
    if (m && !wantNorm.includes(m[1])) penalty *= 0.78;
    if (isJunk) penalty *= 0.4;
    if (creditOnly) penalty *= 0.8;
    c.score = c.base * penalty;
    c.variant = penalty < 1 || isJunk;
    c.accepted = !isJunk && c.titleSim >= TITLE_MIN && c.artistSim >= ARTIST_MIN && c.base >= 0.7;
    const sugScore = c.titleSim * 0.72 + c.artistSim * 0.28;
    if (!isJunk && c.titleSim >= 0.6 && (!bestSuggestion || sugScore > bestSuggestion.score)) {
      bestSuggestion = { label: `${c.title} by ${c.artist}`, score: sugScore, titleSim: c.titleSim };
    }
    candidates.push(c);
  };

  const hasAccepted = () => candidates.some((c) => c.accepted);
  const acceptAll = (list: Candidate[]) => list.forEach(consider);

  // 1. Primary search on Deezer and iTunes in parallel.
  const [itunesTracks, dzPrimary] = await Promise.all([
    searchItunes(title, artist).catch(() => [] as ItunesTrack[]),
    deezerSearchTracks(`${title} ${artist}`, 25)
  ]);
  acceptAll(dzPrimary.map(makeDeezerCandidate));
  acceptAll(itunesTracks.map(makeItunesCandidate));

  // 2. Title-only Deezer search catches short or numeric titles that the
  //    artist-heavy ranking misses (for example "1-800").
  if (!hasAccepted()) {
    const dzTitleOnly = await deezerSearchTracks(title, 25);
    acceptAll(dzTitleOnly.map(makeDeezerCandidate));
  }

  // 3. Search the artist's catalogue on Deezer, then on iTunes.
  if (!hasAccepted()) {
    const artists = await deezerArtists(artist);
    const matched = artists
      .filter((a) => artistSimilarity(artist, a.name) >= 0.75)
      .slice(0, 2);
    for (const a of matched) {
      const top = await deezerArtistTop(a.id);
      acceptAll(top.map(makeDeezerCandidate));
      if (!hasAccepted()) {
        const catalogue = await deezerArtistAlbumTracks(a.id);
        acceptAll(catalogue.map(makeDeezerCandidate));
      }
    }
  }
  if (!hasAccepted()) {
    const iTunesArtistTracks = await searchItunesArtistSongs(artist);
    acceptAll(iTunesArtistTracks.map(makeItunesCandidate));
  }

  const wikiPromise = wikipediaSongGenres(title, artist).catch(
    () => ({ votes: [] as { key: string; weight: number }[], artistConfirmed: false, ok: false })
  );
  let accepted = candidates.filter((c) => c.accepted);

  if (!accepted.length) {
    // The wanted artist may be a featured singer (or other credited performer)
    // that the catalogue does not list. If the song's Wikipedia page confirms
    // that artist, accept the best title match.
    const wikiCheck = await wikiPromise;
    if (wikiCheck.artistConfirmed) {
      const junk = /\b(karaoke|tribute|made famous|made popular|originally performed|originally sung|in the style of|instrumental|cover band)\b/;
      const pageArtist = wikiCheck.pageArtist || "";
      const titleMatches = candidates
        .filter((c) => c.titleSim >= 0.88 && !junk.test(normalizeText(c.title)) && !junk.test(normalizeText(c.artist)))
        .sort((a, b) => {
          if (pageArtist) {
            const aMatch = artistSimilarity(pageArtist, a.artist);
            const bMatch = artistSimilarity(pageArtist, b.artist);
            if (Math.abs(bMatch - aMatch) > 0.05) return bMatch - aMatch;
          }
          if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
          if (a.variant !== b.variant) return a.variant ? 1 : -1;
          return 0;
        });
      if (titleMatches.length) {
        titleMatches[0].accepted = true;
        accepted = [titleMatches[0]];
      }
    }
  }

  if (!accepted.length) {
    return {
      status: 404,
      body: {
        error: "We could not find that exact song. Check the title and artist spelling.",
        suggestion: bestSuggestion && (bestSuggestion as any).titleSim >= 0.72 ? (bestSuggestion as any).label : null
      }
    };
  }

  // Genre votes come from the wanted artist's own recordings when we have them.
  // Covers or duets where the artist is only a guest must not change the genre.
  const primaryAccepted = accepted.filter((c) => !c.creditOnly);
  const creditedAccepted = accepted.filter((c) => c.creditMatch);
  const votePool = primaryAccepted.length ? primaryAccepted : creditedAccepted.length ? creditedAccepted : accepted;

  // Deezer album genres for the best few distinct albums (also gives release year/art).
  const albumInfoMap = new Map<number, DeezerAlbumInfo | null>();
  const dzByAlbum = new Map<number, number>();
  for (const c of votePool) {
    if (c.source !== "deezer" || !c.deezerAlbumId) continue;
    const prev = dzByAlbum.get(c.deezerAlbumId);
    if (prev === undefined || c.score > prev) dzByAlbum.set(c.deezerAlbumId, c.score);
  }
  const albumIds = [...dzByAlbum.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([id]) => id);

  const [wikiResult, albumInfos] = await Promise.all([
    wikiPromise,
    Promise.all(albumIds.map(async (id) => ({ id, info: await deezerAlbumInfo(id) })))
  ]);
  for (const { id, info } of albumInfos) albumInfoMap.set(id, info);

  // When Apple's search gave us nothing, read Apple's genre for the same albums
  // through the UPC lookup endpoint (which has its own limit).
  const hasItunesGenre = votePool.some((c) => c.source === "itunes" && genreKeyFromApple(c.itunesGenre || ""));
  if (!hasItunesGenre) {
    const bestByAlbum = new Map<number, Candidate>();
    for (const c of votePool) {
      if (c.source !== "deezer" || !c.deezerAlbumId) continue;
      const prev = bestByAlbum.get(c.deezerAlbumId);
      if (!prev || c.score > prev.score) bestByAlbum.set(c.deezerAlbumId, c);
    }
    await Promise.all(
      albumIds.map(async (albumId) => {
        const info = albumInfoMap.get(albumId);
        if (!info?.upc) return;
        const tracks = await itunesAlbumTracksByUpc(info.upc);
        if (!tracks.length) return;
        const target = bestByAlbum.get(albumId);
        if (!target) return;
        let bestTrack: ItunesTrack | null = null;
        let bestScore = 0;
        for (const t of tracks) {
          const titleSim = titleSimilarity(target.title, t.trackName || "");
          const artistSim = artistSimilarity(target.artist, t.artistName || "");
          if (titleSim >= 0.85 && artistSim >= 0.6) {
            const sc = titleSim * 0.6 + artistSim * 0.4;
            if (sc > bestScore) {
              bestScore = sc;
              bestTrack = t;
            }
          }
        }
        if (bestTrack?.primaryGenreName) target.appleGenre = bestTrack.primaryGenreName.trim();
      })
    );
  }

  // Genre votes from all sources.
  const votes = new Map<string, number>();
  const support = new Map<string, number>();
  const voteOrder: string[] = [];
  const addVote = (key: string, weight: number, count = 1) => {
    if (!key || !GENRES[key] || weight <= 0) return;
    if (!votes.has(key)) {
      votes.set(key, 0);
      support.set(key, 0);
      voteOrder.push(key);
    }
    votes.set(key, (votes.get(key) || 0) + weight);
    support.set(key, (support.get(key) || 0) + count);
  };
  const sourceWeightForScores = (scores: number[], scale: number) => {
    if (!scores.length) return 0;
    const sorted = [...scores].sort((a, b) => b - a);
    const best = sorted[0];
    const others = sorted.slice(1).reduce((a, b) => a + b, 0);
    return scale * (0.7 * best + 0.3 * Math.min(1, others / 2));
  };

  // Apple genres (from search results or from UPC lookups)
  {
    const byGenre = new Map<string, number[]>();
    for (const c of votePool) {
      const rawGenre = c.source === "itunes" ? c.itunesGenre || "" : c.appleGenre || "";
      if (!rawGenre) continue;
      const key = genreKeyFromApple(rawGenre);
      if (!key || !GENRES[key]) continue;
      const arr = byGenre.get(key) || [];
      arr.push(c.score);
      byGenre.set(key, arr);
    }
    for (const [key, scores] of byGenre) addVote(key, sourceWeightForScores(scores, 1.0), scores.length);
  }

  // Wikipedia votes
  for (const v of wikiResult.votes) addVote(v.key, v.weight, 1);

  // Deezer votes
  {
    const byGenre = new Map<string, number[]>();
    for (const [albumId, bestScore] of dzByAlbum) {
      const info = albumInfoMap.get(albumId);
      if (!info?.genreKey) continue;
      const key = info.genreKey;
      if (!GENRES[key]) continue;
      const arr = byGenre.get(key) || [];
      arr.push(bestScore);
      byGenre.set(key, arr);
    }
    for (const [key, scores] of byGenre) addVote(key, sourceWeightForScores(scores, 0.6), scores.length);
  }

  if (process.env.DEBUG_ANALYZE) {
    console.error(`[analyze] ${title} — ${artist}`);
    console.error(
      "  accepted:",
      JSON.stringify(
        accepted.map((c) => ({
          src: c.source,
          title: c.title,
          artist: c.artist,
          score: Math.round(c.score * 100) / 100,
          variant: c.variant,
          g: c.source === "itunes" ? c.itunesGenre : albumInfoMap.get(c.deezerAlbumId || 0)?.genreKey || ""
        }))
      )
    );
    console.error("  votes:", JSON.stringify(voteOrder.map((k) => `${k}=${(votes.get(k) || 0).toFixed(2)}`)));
  }

  // Classical recordings found through ordinary catalogues are often tagged
  // oddly (for example "Alternative"). Composer names and classical albums are
  // a strong signal.
  if ((votes.get("classical") || 0) < 1.2) {
    const COMPOSER_NAMES =
      /\b(debussy|beethoven|mozart|bach|chopin|vivaldi|tchaikovsky|pachelbel|brahms|liszt|schubert|handel|haydn|wagner|verdi|ravel|satie|grieg|dvorak|mahler|prokofiev|rachmaninoff|stravinsky|schumann|mendelssohn|elgar|holst|puccini|rossini|telemann|scarlatti|albinoni|boccherini|corelli|purcell|monteverdi|palestrina|byrd|saint saens|faure|sibelius|shostakovich|bartok|smetana|paganini|albeniz|granados|rodrigo|tarrega)\b/;
    if (accepted.some((c) => COMPOSER_NAMES.test(normalizeText(c.artist)))) addVote("classical", 1.6, 1);
  }

  // Obvious holiday titles are holidays even when the sources tag them as pop.
  const HOLIDAY_TITLE_BOOST =
    /\b(christmas|xmas|navidad|noel|jingle bell|jingle bells|santa claus|mistletoe|feliz|silent night|holy night|rudolph|frosty|let it snow|white christmas|last christmas|winter wonderland)\b/;
  if (HOLIDAY_TITLE_BOOST.test(normalizeText(title))) addVote("holiday", 1.5);

  let genreKey = "";
  let winWeight = 0;
  let winSupport = 0;
  for (const key of voteOrder) {
    const w = votes.get(key) || 0;
    const sCount = support.get(key) || 0;
    if (w > winWeight + 1e-9 || (Math.abs(w - winWeight) <= 1e-9 && sCount > winSupport)) {
      winWeight = w;
      winSupport = sCount;
      genreKey = key;
    }
  }

  const genreInfo = genreInfoFor(genreKey);
  const genreName = genreInfo.name;

  // Pick the track to show. Prefer a track whose source agrees with the winning
  // genre, then the best match that is not a variant version.
  const candidateGenre = (c: Candidate): string => {
    if (c.source === "itunes") return genreKeyFromApple(c.itunesGenre || "");
    if (c.appleGenre) return genreKeyFromApple(c.appleGenre);
    if (c.deezerAlbumId) return albumInfoMap.get(c.deezerAlbumId)?.genreKey || "";
    return "";
  };
  const pool = accepted.slice();
  const wantArtistNorm = normalizeText(artist);
  pool.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 1e-9) return b.score - a.score;
    if (a.variant !== b.variant) return a.variant ? 1 : -1;
    const aExact = normalizeText(a.artist) === wantArtistNorm ? 1 : 0;
    const bExact = normalizeText(b.artist) === wantArtistNorm ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    if (a.creditMatch !== b.creditMatch) return a.creditMatch ? -1 : 1;
    const aMain = artistSimilarity(artist, a.artist);
    const bMain = artistSimilarity(artist, b.artist);
    if (Math.abs(bMain - aMain) > 0.05) return bMain - aMain;
    const aGenre = genreKey && candidateGenre(a) === genreKey ? 1 : 0;
    const bGenre = genreKey && candidateGenre(b) === genreKey ? 1 : 0;
    if (aGenre !== bGenre) return bGenre - aGenre;
    if (a.source !== b.source) return a.source === "itunes" ? -1 : 1;
    return 0;
  });
  const best = pool[0];

  // Enrich the chosen Deezer track with its album details.
  if (best.source === "deezer" && best.deezerAlbumId) {
    let info = albumInfoMap.get(best.deezerAlbumId);
    if (info === undefined) {
      info = await deezerAlbumInfo(best.deezerAlbumId);
      albumInfoMap.set(best.deezerAlbumId, info);
    }
    if (info) {
      if (!best.album && info.title) best.album = info.title;
      if (info.artwork) best.artwork = info.artwork;
      if (!best.releaseDate && info.releaseDate) best.releaseDate = info.releaseDate;
    }
  }

  // Recommendations: Deezer genre chart, iTunes genre search, then similar artists.
  let recs: Recommendation[] = [];
  if (genreInfo.deezer) {
    try {
      const chart = await deezerChart(genreInfo.deezer);
      recs = dedupeRecommendations(chart, best.artist, best.title, genreKey);
    } catch {
      recs = [];
    }
  }
  if (recs.length < 8 && genreKey) {
    try {
      const more = await itunesGenreRecommendations(genreKey, genreName);
      recs = dedupeRecommendations([...recs, ...more], best.artist, best.title, genreKey);
    } catch {
      // Keep what we have.
    }
  }
  if (recs.length < 8) {
    const artistIds: number[] = [];
    const pushId = (id?: number) => {
      if (id && !artistIds.includes(id)) artistIds.push(id);
    };
    if (best.source === "deezer") pushId(best.deezerArtistId);
    for (const c of accepted) if (c.source === "deezer") pushId(c.deezerArtistId);
    if (!artistIds.length) {
      const found = await deezerArtists(artist);
      const match = found.find((a) => artistSimilarity(artist, a.name) >= 0.75);
      if (match) pushId(match.id);
    }
    try {
      const more = await deezerRelatedRecommendations(artistIds, { title: best.title, artist: best.artist });
      recs = dedupeRecommendations([...recs, ...more], best.artist, best.title, genreKey);
    } catch {
      // Keep what we have.
    }
  }
  if (recs.length < 8 && genreKey === "holiday") {
    try {
      const more = await deezerHolidayRecommendations();
      recs = dedupeRecommendations([...recs, ...more], best.artist, best.title, genreKey);
    } catch {
      // Keep what we have.
    }
  }
  recs = recs.slice(0, 10);

  const result = {
    status: 200,
    body: {
      song: {
        title: best.title,
        artist: best.artist,
        album: best.album || "",
        artwork: best.artwork || "",
        preview: best.preview || "",
        link: best.link || "",
        releaseDate: best.releaseDate || "",
        genre: genreName
      },
      genre: {
        name: genreName,
        description: genreInfo.description,
        related: genreInfo.related
      },
      recommendations: recs
    }
  };
  if (wikiResult.ok !== false) setCached(analysisKey, result);
  return result;
}

// ---------- accounts & storage ----------

const DATA_DIR = join(import.meta.dir, "data");
mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(join(DATA_DIR, "app.db"));
db.run("PRAGMA journal_mode = WAL");
db.run(`CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  totp_secret TEXT,
  totp_pending TEXT,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_required INTEGER NOT NULL DEFAULT 0,
  theme TEXT NOT NULL DEFAULT 'light',
  created_at INTEGER NOT NULL
)`);
{
  const userCols = db.query("PRAGMA table_info(users)").all() as { name: string }[];
  if (!userCols.some((col) => col.name === "totp_required")) {
    db.run("ALTER TABLE users ADD COLUMN totp_required INTEGER NOT NULL DEFAULT 0");
  }
}
db.run(`CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
)`);
db.run(`CREATE TABLE IF NOT EXISTS saved_searches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query_title TEXT NOT NULL,
  query_artist TEXT NOT NULL,
  song_title TEXT NOT NULL,
  song_artist TEXT NOT NULL,
  genre TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id, query_title, query_artist)
)`);

type UserRow = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  password_hash: string;
  totp_secret: string | null;
  totp_pending: string | null;
  totp_enabled: number;
  totp_required: number;
  theme: string;
  created_at: number;
};

type SavedRow = {
  id: number;
  user_id: number;
  query_title: string;
  query_artist: string;
  song_title: string;
  song_artist: string;
  genre: string;
  payload: string;
  created_at: number;
  updated_at: number;
};

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_COOKIE = "session";
const MAX_JSON_BYTES = 64 * 1024;

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}

async function readJson(req: Request): Promise<Record<string, any>> {
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_JSON_BYTES) return {};
  try {
    const data = JSON.parse(text);
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch (err) {
    return {};
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function parseCookies(req: Request): Record<string, string> {
  const out: Record<string, string> = {};
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(value);
      } catch {
        out[key] = value;
      }
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  try {
    if (new URL(req.url).protocol === "https:") return true;
  } catch (err) {}
  const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}

function sessionCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${Math.floor(SESSION_MS / 1000)}${secure ? "; Secure" : ""}`;
}

function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? "; Secure" : ""}`;
}

function createSession(userId: number): string {
  const token = randomBytes(32).toString("hex");
  const now = Date.now();
  db.query("DELETE FROM sessions WHERE expires_at < ?").run(now);
  db.query("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)").run(
    hashToken(token),
    userId,
    now + SESSION_MS,
    now
  );
  return token;
}

function getSessionUser(req: Request): UserRow | null {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = db.query("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?").get(tokenHash) as
    | { user_id: number; expires_at: number }
    | null;
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    db.query("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  const user = db.query("SELECT * FROM users WHERE id = ?").get(session.user_id) as UserRow | null;
  return user || null;
}

function publicUser(user: UserRow) {
  return {
    id: user.id,
    username: user.username,
    firstName: user.first_name,
    lastName: user.last_name,
    twoFactorEnabled: !!user.totp_enabled,
    twoFactorSetupRequired: !!user.totp_required && !user.totp_enabled,
    theme: user.theme === "dark" ? "dark" : "light"
  };
}

function publicSaved(row: SavedRow) {
  let result: unknown = null;
  try {
    result = JSON.parse(row.payload);
  } catch {
    result = null;
  }
  return {
    id: row.id,
    queryTitle: row.query_title,
    queryArtist: row.query_artist,
    title: row.song_title,
    artist: row.song_artist,
    genre: row.genre,
    savedAt: row.updated_at,
    result
  };
}

function validateUsername(username: string): string | null {
  if (!username) return "Enter a username.";
  if (username.length < 3 || username.length > 30) return "Use a username with 3 to 30 characters.";
  if (!/^[A-Za-z0-9._-]+$/.test(username)) return "Use only letters, numbers, dots, dashes or underscores in the username.";
  return null;
}

function validatePassword(password: string): string | null {
  if (password.length < 8) return "Use a password with at least 8 characters.";
  if (password.length > 200) return "Use a password with 200 characters or fewer.";
  return null;
}

// ---------- two-factor authentication (TOTP) ----------

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const idx = BASE32.indexOf(char);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totpCode(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  msg.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac("sha1", key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1000000).padStart(6, "0");
}

function verifyTotp(secret: string, code: string): boolean {
  const clean = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const counter = Math.floor(Date.now() / 30000);
  for (let i = -1; i <= 1; i++) {
    if (totpCode(secret, counter + i) === clean) return true;
  }
  return false;
}

// ---------- QR code for authenticator app setup ----------

const QR_ECC_M: { ec: number; g1: number; d1: number; g2: number; d2: number }[] = [
  { ec: 10, g1: 1, d1: 16, g2: 0, d2: 0 },
  { ec: 16, g1: 1, d1: 28, g2: 0, d2: 0 },
  { ec: 26, g1: 1, d1: 44, g2: 0, d2: 0 },
  { ec: 18, g1: 2, d1: 32, g2: 0, d2: 0 },
  { ec: 24, g1: 2, d1: 43, g2: 0, d2: 0 },
  { ec: 16, g1: 4, d1: 27, g2: 0, d2: 0 },
  { ec: 18, g1: 4, d1: 31, g2: 0, d2: 0 },
  { ec: 22, g1: 2, d1: 38, g2: 2, d2: 39 },
  { ec: 22, g1: 3, d1: 36, g2: 2, d2: 37 },
  { ec: 26, g1: 4, d1: 43, g2: 1, d2: 44 }
];

const QR_ALIGN: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50]
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function qrRsGenerator(degree: number): number[] {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], GF_EXP[i]);
    }
    gen = next;
  }
  return gen;
}

function qrRsRemainder(data: number[], degree: number): number[] {
  const gen = qrRsGenerator(degree);
  const rem = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < degree; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

function qrMaskBit(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: return false;
  }
}

function qrPenalty(m: number[][]): number {
  const n = m.length;
  let score = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      let prev = -1;
      for (let b = 0; b < n; b++) {
        const v = pass === 0 ? m[a][b] : m[b][a];
        if (v === prev) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          prev = v;
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      const v = m[y][x];
      if (v === m[y][x + 1] && v === m[y + 1][x] && v === m[y + 1][x + 1]) score += 3;
    }
  }
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  const matches = (get: (i: number) => number, start: number, pat: number[]) => {
    for (let i = 0; i < 11; i++) if (get(start + i) !== pat[i]) return false;
    return true;
  };
  for (let a = 0; a < n; a++) {
    for (let start = 0; start <= n - 11; start++) {
      const rowGet = (i: number) => m[a][i];
      const colGet = (i: number) => m[i][a];
      if (matches(rowGet, start, p1) || matches(rowGet, start, p2)) score += 40;
      if (matches(colGet, start, p1) || matches(colGet, start, p2)) score += 40;
    }
  }
  let dark = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) dark += m[y][x];
  const percent = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

function qrEncode(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  let version = 0;
  let dataCodewords = 0;
  for (let v = 1; v <= QR_ECC_M.length; v++) {
    const spec = QR_ECC_M[v - 1];
    const total = spec.g1 * spec.d1 + spec.g2 * spec.d2;
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + bytes.length * 8 <= total * 8) {
      version = v;
      dataCodewords = total;
      break;
    }
  }
  if (!version) throw new Error("QR content is too long.");
  const spec = QR_ECC_M[version - 1];
  const countBits = version <= 9 ? 8 : 16;

  const bits: number[] = [];
  const pushBits = (value: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCodewords * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let value = 0;
    for (let j = 0; j < 8; j++) value = (value << 1) | bits[i + j];
    data.push(value);
  }
  for (let pad = 0; data.length < dataCodewords; pad++) data.push(pad % 2 === 0 ? 0xec : 0x11);

  const blocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b = 0; b < spec.g1 + spec.g2; b++) {
    const len = b < spec.g1 ? spec.d1 : spec.d2;
    const block = data.slice(offset, offset + len);
    offset += len;
    blocks.push(block);
    ecBlocks.push(qrRsRemainder(block, spec.ec));
  }
  const stream: number[] = [];
  const maxLen = Math.max(...blocks.map((block) => block.length));
  for (let i = 0; i < maxLen; i++) {
    for (const block of blocks) if (i < block.length) stream.push(block[i]);
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const ec of ecBlocks) stream.push(ec[i]);
  }

  const size = 17 + version * 4;
  const base = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const set = (x: number, y: number, dark: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    base[y][x] = dark ? 1 : 0;
    reserved[y][x] = true;
  };

  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, dist !== 2 && dist !== 4 ? 1 : 0);
      }
    }
  }
  for (let i = 0; i < size; i++) {
    if (!reserved[6][i]) set(i, 6, i % 2 === 0 ? 1 : 0);
    if (!reserved[i][6]) set(6, i, i % 2 === 0 ? 1 : 0);
  }
  const align = QR_ALIGN[version - 1];
  for (const cy of align) {
    for (const cx of align) {
      if ((cx <= 8 && cy <= 8) || (cx <= 8 && cy >= size - 9) || (cx >= size - 9 && cy <= 8)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
        }
      }
    }
  }

  const drawFormat = (matrix: number[][], mask: number) => {
    let rem = mask; // ECC level M is 00, so the 5 data bits are just the mask.
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((mask << 10) | (rem & 0x3ff)) ^ 0x5412;
    const bitAt = (i: number) => (fmt >>> i) & 1;
    const put = (x: number, y: number, v: number) => {
      matrix[y][x] = v;
      reserved[y][x] = true;
    };
    for (let i = 0; i <= 5; i++) put(8, i, bitAt(i));
    put(8, 7, bitAt(6));
    put(8, 8, bitAt(7));
    put(7, 8, bitAt(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bitAt(i));
    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, bitAt(i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, bitAt(i));
    put(8, size - 8, 1);
  };
  drawFormat(base, 0);

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vbits = (version << 12) | (rem & 0xfff);
    for (let i = 0; i < 18; i++) {
      const bit = (vbits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const c = Math.floor(i / 3);
      set(a, c, bit);
      set(c, a, bit);
    }
  }

  let dataBit = 0;
  const totalBits = stream.length * 8;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (let c = 0; c < 2; c++) {
        const x = col - c;
        if (reserved[row][x]) continue;
        const bit = dataBit < totalBits ? (stream[dataBit >>> 3] >>> (7 - (dataBit & 7))) & 1 : 0;
        dataBit++;
        base[row][x] = bit;
      }
    }
    upward = !upward;
  }

  let best: number[][] | null = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const candidate = base.map((row) => row.slice());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!reserved[y][x] && qrMaskBit(mask, x, y)) candidate[y][x] ^= 1;
      }
    }
    drawFormat(candidate, mask);
    const score = qrPenalty(candidate);
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return (best as number[][]).map((row) => row.map((v) => v === 1));
}

function qrCodeDataUrl(text: string): string {
  const modules = qrEncode(text);
  const n = modules.length;
  const quiet = 4;
  const dim = n + quiet * 2;
  let path = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (modules[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><path d="${path}" fill="#000000"/></svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
}

// ---------- rate limits & request helpers ----------

type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();

function rateLimit(bucket: string, limit: number, windowMs: number): { blocked: boolean; retryAfter: number } {
  const now = Date.now();
  let rec = rateBuckets.get(bucket);
  if (!rec || rec.resetAt <= now) {
    rec = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(bucket, rec);
  }
  rec.count++;
  if (rateBuckets.size > 10000) {
    for (const [key, value] of rateBuckets) {
      if (value.resetAt <= now) rateBuckets.delete(key);
    }
  }
  return { blocked: rec.count > limit, retryAfter: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)) };
}

function rateClear(bucket: string) {
  rateBuckets.delete(bucket);
}

function clientKey(req: Request): string {
  try {
    const addr = server.requestIP(req);
    if (addr && addr.address) return addr.address;
  } catch (err) {}
  return "local";
}

function tooManyAttempts(bucket: string, limit: number, windowMs: number): Response | null {
  const hit = rateLimit(bucket, limit, windowMs);
  if (!hit.blocked) return null;
  return json(
    { error: "Too many attempts. Wait a few minutes and try again." },
    429,
    { "Retry-After": String(hit.retryAfter) }
  );
}

// ---------- auth / account handlers ----------

async function handleRegister(req: Request): Promise<Response> {
  const limited = tooManyAttempts(`register-ip:${clientKey(req)}`, 20, 60 * 60 * 1000);
  if (limited) return limited;
  const body = await readJson(req);
  const username = str(body.username);
  const firstName = str(body.firstName);
  const lastName = str(body.lastName);
  const password = typeof body.password === "string" ? body.password : "";

  const usernameErr = validateUsername(username);
  if (usernameErr) return json({ error: usernameErr, field: "username" }, 400);
  if (!firstName || firstName.length > 60) return json({ error: "Enter your first name.", field: "firstName" }, 400);
  if (!lastName || lastName.length > 60) return json({ error: "Enter your last name.", field: "lastName" }, 400);
  const passwordErr = validatePassword(password);
  if (passwordErr) return json({ error: passwordErr, field: "password" }, 400);

  const existing = db.query("SELECT id FROM users WHERE username = ?").get(username);
  if (existing) return json({ error: "That username is already taken.", field: "username" }, 409);

  const hash = await Bun.password.hash(password);
  const info = db
    .query("INSERT INTO users (username, first_name, last_name, password_hash, totp_required, created_at) VALUES (?, ?, ?, ?, 1, ?)")
    .run(username, firstName, lastName, hash, Date.now());
  const user = db.query("SELECT * FROM users WHERE id = ?").get(Number(info.lastInsertRowid)) as UserRow;
  const token = createSession(user.id);
  return json({ user: publicUser(user) }, 200, { "Set-Cookie": sessionCookie(token, isHttpsRequest(req)) });
}

async function handleLogin(req: Request): Promise<Response> {
  const body = await readJson(req);
  const username = str(body.username);
  const password = typeof body.password === "string" ? body.password : "";
  const code = str(body.code);

  if (!username || !password) {
    return json({ error: "Enter your username and password." }, 400);
  }

  const limited =
    tooManyAttempts(`login-ip:${clientKey(req)}`, 50, 15 * 60 * 1000) ||
    tooManyAttempts(`login-user:${username.toLowerCase()}`, 10, 15 * 60 * 1000);
  if (limited) return limited;

  const user = db.query("SELECT * FROM users WHERE username = ?").get(username) as UserRow | null;
  if (!user || !(await Bun.password.verify(password, user.password_hash))) {
    return json({ error: "Wrong username or password." }, 401);
  }

  if (user.totp_enabled) {
    if (!code) {
      return json({ twoFactorRequired: true, error: "Enter the 6-digit code from your authenticator app." }, 401);
    }
    if (!user.totp_secret || !verifyTotp(user.totp_secret, code)) {
      return json(
        { twoFactorRequired: true, error: "That code is not correct. Check your authenticator app and try again." },
        401
      );
    }
  }

  rateClear(`login-user:${username.toLowerCase()}`);
  const token = createSession(user.id);
  return json({ user: publicUser(user) }, 200, { "Set-Cookie": sessionCookie(token, isHttpsRequest(req)) });
}

async function handleAccountUpdate(req: Request, user: UserRow): Promise<Response> {
  const body = await readJson(req);
  const next = {
    username: user.username,
    first_name: user.first_name,
    last_name: user.last_name,
    password_hash: user.password_hash,
    theme: user.theme
  };

  const wantsUsername = body.username !== undefined && str(body.username) !== user.username;
  const wantsPassword = typeof body.newPassword === "string" && body.newPassword.length > 0;

  if (wantsUsername || wantsPassword) {
    const limited = tooManyAttempts(`password-check:${user.id}`, 10, 15 * 60 * 1000);
    if (limited) return limited;
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (!currentPassword || !(await Bun.password.verify(currentPassword, user.password_hash))) {
      return json({ error: "Current password is not correct.", field: "currentPassword" }, 400);
    }
    rateClear(`password-check:${user.id}`);
  }

  if (body.firstName !== undefined) {
    const value = str(body.firstName);
    if (!value || value.length > 60) return json({ error: "Enter your first name.", field: "firstName" }, 400);
    next.first_name = value;
  }
  if (body.lastName !== undefined) {
    const value = str(body.lastName);
    if (!value || value.length > 60) return json({ error: "Enter your last name.", field: "lastName" }, 400);
    next.last_name = value;
  }
  if (wantsUsername) {
    const username = str(body.username);
    const usernameErr = validateUsername(username);
    if (usernameErr) return json({ error: usernameErr, field: "username" }, 400);
    const taken = db.query("SELECT id FROM users WHERE username = ? AND id != ?").get(username, user.id);
    if (taken) return json({ error: "That username is already taken.", field: "username" }, 409);
    next.username = username;
  }
  if (wantsPassword) {
    const passwordErr = validatePassword(body.newPassword);
    if (passwordErr) return json({ error: passwordErr, field: "newPassword" }, 400);
    next.password_hash = await Bun.password.hash(body.newPassword);
  }
  if (body.theme !== undefined) {
    if (body.theme !== "light" && body.theme !== "dark") {
      return json({ error: "Choose light or dark mode.", field: "theme" }, 400);
    }
    next.theme = body.theme;
  }

  db.query(
    "UPDATE users SET username = ?, first_name = ?, last_name = ?, password_hash = ?, theme = ? WHERE id = ?"
  ).run(next.username, next.first_name, next.last_name, next.password_hash, next.theme, user.id);

  const fresh = db.query("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
  return json({ user: publicUser(fresh) });
}

async function handleSavedList(user: UserRow): Promise<Response> {
  const rows = db
    .query("SELECT * FROM saved_searches WHERE user_id = ? ORDER BY updated_at DESC")
    .all(user.id) as SavedRow[];
  return json({ saved: rows.map(publicSaved) });
}

async function handleSavedCreate(req: Request, user: UserRow): Promise<Response> {
  const body = await readJson(req);
  const title = str(body.title);
  const artist = str(body.artist);
  if (!title || !artist) {
    return json({ error: "Enter both a song title and an artist." }, 400);
  }
  if (title.length > 200 || artist.length > 200) {
    return json({ error: "Title and artist must be 200 characters or fewer." }, 400);
  }

  const result = await handleAnalyze(title, artist);
  if (result.status !== 200) {
    return json(
      {
        error: (result.body as any).error || "We could not find that song.",
        suggestion: (result.body as any).suggestion || null
      },
      result.status
    );
  }

  const payload = JSON.stringify(result.body);
  const now = Date.now();
  db.query(
    `INSERT INTO saved_searches
      (user_id, query_title, query_artist, song_title, song_artist, genre, payload, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, query_title, query_artist) DO UPDATE SET
       song_title = excluded.song_title,
       song_artist = excluded.song_artist,
       genre = excluded.genre,
       payload = excluded.payload,
       updated_at = excluded.updated_at`
  ).run(user.id, title, artist, result.body.song.title, result.body.song.artist, result.body.genre.name, payload, now, now);

  const row = db
    .query("SELECT * FROM saved_searches WHERE user_id = ? AND query_title = ? AND query_artist = ?")
    .get(user.id, title, artist) as SavedRow;
  return json({ saved: publicSaved(row) }, 201);
}

function handleSavedDelete(user: UserRow, id: number): Response {
  const info = db.query("DELETE FROM saved_searches WHERE id = ? AND user_id = ?").run(id, user.id);
  if (!info.changes) return json({ error: "Saved search not found." }, 404);
  return json({ ok: true });
}

async function handleApi(req: Request, url: URL): Promise<Response> {
  const method = req.method.toUpperCase();
  const path = url.pathname;

  if (method !== "GET" && method !== "HEAD") {
    const origin = req.headers.get("origin");
    const site = req.headers.get("sec-fetch-site");
    if (site === "cross-site" || (origin && origin !== url.origin)) {
      return json({ error: "This request was blocked for your safety." }, 403);
    }
  }

  if (path === "/api/auth/me" && method === "GET") {
    const user = getSessionUser(req);
    return user ? json({ user: publicUser(user) }) : json({ error: "Not logged in." }, 401);
  }
  if (path === "/api/auth/register" && method === "POST") return handleRegister(req);
  if (path === "/api/auth/login" && method === "POST") return handleLogin(req);

  const user = getSessionUser(req);
  if (!user) return json({ error: "Please log in to continue." }, 401);

  const needsMfaSetup = !!user.totp_required && !user.totp_enabled;
  if (needsMfaSetup) {
    const allowed =
      (path === "/api/auth/logout" && method === "POST") ||
      (path === "/api/account/2fa/setup" && method === "POST") ||
      (path === "/api/account/2fa/enable" && method === "POST");
    if (!allowed) {
      return json(
        { error: "Set up two-factor authentication before you use the site.", twoFactorSetupRequired: true },
        403
      );
    }
  }

  if (path === "/api/auth/logout" && method === "POST") {
    const token = parseCookies(req)[SESSION_COOKIE];
    if (token) db.query("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
    return json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie(isHttpsRequest(req)) });
  }
  if (path === "/api/account" && method === "PATCH") return handleAccountUpdate(req, user);

  if (path === "/api/account/2fa/setup" && method === "POST") {
    if (user.totp_enabled) return json({ error: "Two-factor authentication is already on." }, 400);
    const secret = base32Encode(randomBytes(20));
    db.query("UPDATE users SET totp_pending = ? WHERE id = ?").run(secret, user.id);
    const label = encodeURIComponent("Song Genre Finder") + ":" + encodeURIComponent(user.username);
    const otpauthUri = `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent("Song Genre Finder")}&algorithm=SHA1&digits=6&period=30`;
    return json({ secret, otpauthUri, qrDataUrl: qrCodeDataUrl(otpauthUri) });
  }
  if (path === "/api/account/2fa/enable" && method === "POST") {
    if (user.totp_enabled) return json({ error: "Two-factor authentication is already on." }, 400);
    const limited = tooManyAttempts(`2fa-enable:${user.id}`, 10, 10 * 60 * 1000);
    if (limited) return limited;
    const body = await readJson(req);
    const code = str(body.code);
    if (!user.totp_pending) return json({ error: "Start the setup again to get a new key." }, 400);
    if (!verifyTotp(user.totp_pending, code)) {
      return json({ error: "That code is not correct. Check the key and the time on your device." }, 400);
    }
    rateClear(`2fa-enable:${user.id}`);
    db.query("UPDATE users SET totp_secret = ?, totp_enabled = 1, totp_required = 0, totp_pending = NULL WHERE id = ?").run(
      user.totp_pending,
      user.id
    );
    const fresh = db.query("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    return json({ user: publicUser(fresh) });
  }
  if (path === "/api/account/2fa/disable" && method === "POST") {
    if (!user.totp_enabled) return json({ error: "Two-factor authentication is already off." }, 400);
    const limited = tooManyAttempts(`password-check:${user.id}`, 10, 15 * 60 * 1000);
    if (limited) return limited;
    const body = await readJson(req);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password || !(await Bun.password.verify(password, user.password_hash))) {
      return json({ error: "Current password is not correct.", field: "password" }, 400);
    }
    rateClear(`password-check:${user.id}`);
    db.query("UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = 0 WHERE id = ?").run(user.id);
    const fresh = db.query("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    return json({ user: publicUser(fresh) });
  }

  if (path === "/api/saved" && method === "GET") return handleSavedList(user);
  if (path === "/api/saved" && method === "POST") return handleSavedCreate(req, user);
  const savedMatch = path.match(/^\/api\/saved\/(\d+)$/);
  if (savedMatch && method === "DELETE") return handleSavedDelete(user, Number(savedMatch[1]));

  if (path === "/api/analyze" && method === "GET") {
    const title = (url.searchParams.get("title") || "").trim();
    const artist = (url.searchParams.get("artist") || "").trim();
    if (!title || !artist) {
      return json({ error: "Enter both a song title and an artist." }, 400);
    }
    if (title.length > 200 || artist.length > 200) {
      return json({ error: "Title and artist must be 200 characters or fewer." }, 400);
    }
    try {
      const result = await handleAnalyze(title, artist);
      return json(result.body, result.status);
    } catch (err) {
      console.error("analyze failed:", err);
      return json({ error: "The music catalogue is not responding right now. Please try again in a moment." }, 502);
    }
  }

  return json({ error: "Not found." }, 404);
}

// ---------- server ----------

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".png": "image/png"
};

function serveFile(name: string): Response {
  const filePath = resolve(PUBLIC_DIR, name);
  const file = Bun.file(filePath);
  const ext = filePath.slice(filePath.lastIndexOf("."));
  return new Response(file, {
    headers: { "Content-Type": MIME[ext] || "application/octet-stream" }
  });
}

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https:; media-src 'self' https:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cross-Origin-Opener-Policy": "same-origin"
};

function withSecurityHeaders(res: Response, req: Request): Response {
  const headers = new Headers(res.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  if (isHttpsRequest(req) && !headers.has("Strict-Transport-Security")) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const server = Bun.serve({
  hostname: "0.0.0.0",
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const response = await handleRequest(req, url);
    return withSecurityHeaders(response, req);
  }
});

async function handleRequest(req: Request, url: URL): Promise<Response> {
  const method = req.method.toUpperCase();

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (url.pathname.startsWith("/api/") && contentLength > MAX_JSON_BYTES) {
    return json({ error: "Request is too large." }, 413);
  }

    try {
      if (url.pathname.startsWith("/api/")) {
        return await handleApi(req, url);
      }

      if (method !== "GET" && method !== "HEAD") {
        return new Response("Method not allowed", { status: 405 });
      }

      if (url.pathname === "/") {
        if (getSessionUser(req)) return Response.redirect(new URL("/app", url), 302);
        return serveFile("index.html");
      }
      if (url.pathname === "/app" || url.pathname === "/app/") {
        const appUser = getSessionUser(req);
        if (!appUser) return Response.redirect(new URL("/", url), 302);
        if (appUser.totp_required && !appUser.totp_enabled) {
          return Response.redirect(new URL("/setup", url), 302);
        }
        return serveFile("app.html");
      }
      if (url.pathname === "/setup" || url.pathname === "/setup/" || url.pathname === "/setup-2fa.html") {
        const setupUser = getSessionUser(req);
        if (!setupUser) return Response.redirect(new URL("/", url), 302);
        if (!setupUser.totp_required || setupUser.totp_enabled) {
          return Response.redirect(new URL("/app", url), 302);
        }
        return serveFile("setup-2fa.html");
      }
      if (url.pathname === "/index.html") return Response.redirect(new URL("/", url), 302);
      if (url.pathname === "/app.html") return Response.redirect(new URL("/app", url), 302);

      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Not found", { status: 404 });
      }
      // Site files sit at the repository root, next to the server code and data.
      // Never serve the server code, database, logs, or dotfiles as static files.
      const lowerPath = pathname.toLowerCase();
      if (
        lowerPath.startsWith("/.") ||
        /^\/(data|node_modules)(\/|$)/.test(lowerPath) ||
        /^\/(server\.ts|package\.json|start\.cmd)(\/|$)/.test(lowerPath)
      ) {
        return new Response("Not found", { status: 404 });
      }
      const filePath = resolve(PUBLIC_DIR, "." + normalize(pathname));
      if (!filePath.startsWith(resolve(PUBLIC_DIR))) {
        return new Response("Not found", { status: 404 });
      }
      const file = Bun.file(filePath);
      if (!(await file.exists())) {
        return new Response("Not found", { status: 404 });
      }
      const ext = filePath.slice(filePath.lastIndexOf("."));
      return new Response(file, {
        headers: { "Content-Type": MIME[ext] || "application/octet-stream" }
      });
    } catch (err) {
      console.error("request failed:", err);
      return json({ error: "Something went wrong on the server. Please try again." }, 500);
    }
}

console.log(`Song Genre Finder is running at http://127.0.0.1:${server.port} (listening on all network interfaces)`);
