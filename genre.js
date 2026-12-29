// Genre lookup for the Song Genre Finder. Runs fully in the browser.
(function () {
  "use strict";

  const DEBUG_ANALYZE = false;
  const USER_AGENT = "SongGenreFinder/1.0";

const GENRES = {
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
  anime: { description: "Music from or inspired by Japanese animation, from theme songs to scores.", related: ["J-Pop", "Soundtrack"], deezer: 16 },
  asian: { description: "Pop and traditional music from across Asia.", related: ["K-Pop", "J-Pop", "Pop"], deezer: 16 },
  "dance/electronic": { description: "Electronic music made for dancing.", related: ["Dance", "Electronic", "Pop"], deezer: 113 },
  rnb: { description: "Smooth, groove-led music with rich vocals.", related: ["R&B/Soul", "Soul", "Pop"], deezer: 165 },
  punk: { description: "Fast, raw rock with a DIY spirit and plenty of attitude.", related: ["Rock", "Hard Rock", "Alternative"], deezer: 152 },
  gospel: { description: "Uplifting music rooted in Christian worship, with rich vocals and big harmonies.", related: ["R&B/Soul", "Soul", "Pop"], deezer: 165 },
  world: { description: "Traditional and modern music from cultures around the world.", related: ["Latin", "Afrobeats", "Reggae"] },
  holiday: { description: "Festive music written for the holiday season: carols, pop classics and winter songs.", related: ["Pop", "Classical", "Singer/Songwriter"] },
  christmas: { description: "Festive music written for the holiday season: carols, pop classics and winter songs.", related: ["Holiday", "Pop", "Classical"] }
};
const cache = new Map;
const CACHE_MS = 15 * 60 * 1000;
function getCached(key) {
  const entry = cache.get(key);
  if (!entry)
    return;
  if (Date.now() - entry.at > CACHE_MS) {
    cache.delete(key);
    return;
  }
  return entry.value;
}
function setCached(key, value) {
  if (cache.has(key))
    cache.delete(key);
  if (cache.size >= 700) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined)
      cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchJson(url, timeoutMs = 9000) {
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const err = new Error("Upstream request failed (" + res.status + ")");
    err.status = res.status;
    throw err;
  }
  return res.json();
}
let jsonpSeq = 0;
function jsonpGet(url) {
  return new Promise((resolve, reject) => {
    const cbName = "__sgfJsonp" + ++jsonpSeq + "_" + Date.now();
    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout"));
    }, 8000);
    function cleanup() {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      if (script.parentNode)
        script.parentNode.removeChild(script);
      try {
        delete window[cbName];
      } catch (e) {
        window[cbName] = undefined;
      }
    }
    window[cbName] = (data) => {
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("jsonp failed"));
    };
    script.src = url + (url.includes("?") ? "&" : "?") + "output=jsonp&callback=" + encodeURIComponent(cbName);
    document.head.appendChild(script);
  });
}
async function deezerFetch(url) {
  for (let attempt = 0;attempt < 2; attempt++) {
    try {
      const data = await jsonpGet(url);
      if (data && !data.error)
        return data;
    } catch {}
    if (attempt === 0)
      await sleep(700);
  }
  return null;
}
function normalizeText(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['\u2019`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function compactText(value) {
  return value.replace(/\s+/g, "");
}
function tokenSimilarity(a, b) {
  if (!a || !b)
    return 0;
  if (a === b)
    return 1;
  const A = new Set(a.split(" ").filter(Boolean));
  const B = new Set(b.split(" ").filter(Boolean));
  if (!A.size || !B.size)
    return 0;
  let shared = 0;
  for (const token of A)
    if (B.has(token))
      shared++;
  const dice = 2 * shared / (A.size + B.size);
  const containment = shared / Math.min(A.size, B.size);
  return Math.max(dice, 0.65 * containment);
}
function bigramSimilarity(a, b) {
  if (!a || !b)
    return 0;
  if (a === b)
    return 1;
  const grams = (s) => {
    const padded = " " + s.replace(/ /g, "") + " ";
    const map = new Map;
    for (let i = 0;i < padded.length - 1; i++) {
      const g = padded.slice(i, i + 2);
      map.set(g, (map.get(g) || 0) + 1);
    }
    return map;
  };
  const A = grams(a);
  const B = grams(b);
  let shared = 0;
  for (const [g, n] of A)
    shared += Math.min(n, B.get(g) || 0);
  let totalA = 0;
  let totalB = 0;
  for (const n of A.values())
    totalA += n;
  for (const n of B.values())
    totalB += n;
  return totalA + totalB ? 2 * shared / (totalA + totalB) : 0;
}
function cleanTitle(value) {
  const stripped = value.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, " ").replace(/\s+[-\u2013\u2014]\s+.*$/, " ").replace(/\b(feat|feat\.|ft\.?|featuring)\b.*$/i, " ");
  return normalizeText(stripped) || normalizeText(value);
}
function titleVariants(value) {
  const out = new Set;
  const add = (raw) => {
    const cleaned = cleanTitle(raw);
    if (cleaned)
      out.add(cleaned);
    const full = normalizeText(raw);
    if (full)
      out.add(full);
  };
  add(value);
  if (value.includes("/")) {
    for (const part of value.split("/")) {
      if (part.trim())
        add(part);
    }
  }
  return [...out];
}
function titleSimilarity(wantRaw, candRaw) {
  const w = titleVariants(wantRaw);
  const c = titleVariants(candRaw);
  if (!w.length || !c.length)
    return 0;
  let best = 0;
  for (const a of w) {
    for (const b of c) {
      if (!a || !b)
        continue;
      if (a === b || compactText(a) === compactText(b))
        return 1;
      best = Math.max(best, tokenSimilarity(a, b), bigramSimilarity(a, b));
    }
  }
  return best;
}
function artistVariants(value) {
  const out = new Set;
  const add = (raw) => {
    const t = raw.trim();
    if (!t)
      return;
    out.add(t);
    const noThe = t.replace(/^the\s+/, "");
    if (noThe)
      out.add(noThe);
  };
  const full = normalizeText(value);
  if (!full)
    return [];
  add(full);
  const parts = full.split(/\b(?:feat|featuring|ft|with)\b/);
  for (const part of parts) {
    add(part);
    const segments = part.split(/\band\b|\bx\b|,|;|\//);
    for (const seg of segments)
      add(seg);
  }
  return [...out].filter(Boolean);
}
function artistSimilarity(wantRaw, candRaw) {
  const wf = normalizeText(wantRaw);
  const cf = normalizeText(candRaw);
  if (!wf || !cf)
    return 0;
  if (wf === cf || compactText(wf) === compactText(cf))
    return 1;
  const w = artistVariants(wantRaw);
  const c = artistVariants(candRaw);
  let best = 0;
  for (const a of w) {
    for (const b of c) {
      if (!a || !b)
        continue;
      if (a === b || compactText(a) === compactText(b))
        return 1;
      best = Math.max(best, tokenSimilarity(a, b), bigramSimilarity(a, b));
    }
  }
  return best;
}
const VARIANT_WORDS = /\b(instrumental|karaoke|tribute|lullaby|remix|remixed|mixed|mix|live|demo|acoustic|cover|made famous|originally performed|originally sung|in the style of|8 bit|piano version|version|sped up|speed up|slowed|nightcore|reverb|extended|radio edit|edit|mashup|medley|parody|a cappella|acapella|re recorded|rerecorded|unplugged)\b/;
const TITLE_MIN = 0.74;
const ARTIST_MIN = 0.62;
const GENRE_DISPLAY = {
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
function normalizeGenreKey(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['\u2019`]/g, "").replace(/[^a-z0-9&/]+/g, " ").trim();
}
const GENRE_INDEX = new Map;
for (const key of Object.keys(GENRES)) {
  const nk = normalizeGenreKey(key);
  if (nk && !GENRE_INDEX.has(nk))
    GENRE_INDEX.set(nk, key);
  const display = GENRE_DISPLAY[key];
  if (display) {
    const nd = normalizeGenreKey(display);
    if (nd && !GENRE_INDEX.has(nd))
      GENRE_INDEX.set(nd, key);
  }
}
const GENRE_ALIASES = {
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
function genreKeyFromApple(raw) {
  const n = normalizeGenreKey(raw || "");
  if (!n)
    return "";
  if (GENRE_ALIASES[n])
    return GENRE_ALIASES[n];
  const direct = GENRE_INDEX.get(n);
  if (direct)
    return direct;
  if (/\bcountry\b/.test(n))
    return "country";
  if (/\bhip hop\b|\brap\b/.test(n))
    return "hip-hop/rap";
  if (/\br and b\b|\bsoul\b/.test(n))
    return "r&b/soul";
  if (/\bmetal\b/.test(n))
    return "metal";
  if (/\brock\b/.test(n))
    return "rock";
  if (/\bpop\b/.test(n))
    return "pop";
  if (/\bdance\b/.test(n))
    return "dance";
  if (/\belectro/.test(n))
    return "electronic";
  if (/\bjazz\b/.test(n))
    return "jazz";
  if (/\bblues\b/.test(n))
    return "blues";
  if (/\bfolk\b/.test(n))
    return "folk";
  if (/\breggae\b/.test(n))
    return "reggae";
  if (/\blatin\b/.test(n))
    return "latin";
  if (/\bafro/.test(n))
    return "afrobeats";
  if (/\bgospel\b/.test(n))
    return "gospel";
  if (/\bpunk\b/.test(n))
    return "punk";
  if (/\bsoundtrack\b/.test(n))
    return "soundtrack";
  return "";
}
const DEEZER_GENRE_KEYS = {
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
function mapGenreTerm(rawTerm) {
  const t = rawTerm.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['\u2019`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  if (!t || t.length > 70)
    return null;
  const has = (re) => re.test(t);
  if (has(/\b(christmas|xmas|holiday|carol|carols|festive|advent)\b/))
    return "holiday";
  if (has(/\b(k pop|korean pop|korean idol|korean music)\b/) || has(/\bkpop\b/))
    return "k-pop";
  if (has(/\b(j pop|japanese pop|japanese idol)\b/) || has(/\bjpop\b/))
    return "j-pop";
  if (has(/\banime\b/))
    return "anime";
  if (has(/\b(afrobeats?|afropop|afro pop|afro fusion|afroswing|amapiano|hiplife|azonto|alte|afro house|afro r and b|afro r b|afro soul)\b/) || has(/afrobeat/)) {
    return "afrobeats";
  }
  if (has(/\b(corridos?|norteno|nortena|banda|mariachi|ranchera|sierreno|regional mexican|musica mexicana|mexican regional|grupera|tejano)\b/)) {
    return "música mexicana";
  }
  if (has(/\b(reggaeton|dembow|latin trap|perreo|urbano latino|latin urban)\b/))
    return "urbano latino";
  if (has(/\b(cumbia|salsa|merengue|bachata|vallenato|tropical|mambo|cha cha cha)\b/))
    return "música tropical";
  if (has(/\blatin\b/))
    return "latin";
  if (has(/\b(country|bluegrass|americana|outlaw country|bro country|hick hop|western)\b/))
    return "country";
  if (has(/\b(gospel|christian|worship|spiritual|church music)\b/))
    return "gospel";
  if (has(/\b(r and b|rhythm and blues|rnb|soul|motown|neo soul|quiet storm|crunk and b|crunk b|hip hop soul|sophisti pop)\b/)) {
    return "r&b/soul";
  }
  if (has(/\b(hip hop|rap|trap|drill|grime|phonk|gangsta|boom bap|crunk|hyphy|mumble rap|cloud rap|snap music|hip house)\b/)) {
    return "hip-hop/rap";
  }
  if (has(/\b(reggae|dancehall|ragga|ska|rocksteady|lovers rock|dub)\b/))
    return "reggae";
  if (has(/\b(metal|metalcore|thrash|deathcore|djent|grindcore|doom metal|black metal|death metal|power metal|symphonic metal)\b/)) {
    return "metal";
  }
  if (has(/\b(blues|blues rock|delta blues|electric blues|chicago blues|soul blues|swamp blues)\b/))
    return "blues";
  if (has(/\b(punk|pop punk|punk rock|hardcore punk|skate punk|crust punk|street punk)\b/))
    return "punk";
  if (has(/\b(alternative|alt rock|grunge|emo|shoegaze|britpop|brit pop|new wave|post punk|post rock|indie rock|indie pop|noise rock|krautrock|screamo|dream pop|math rock|space rock|madchester|jangle pop)\b/)) {
    return "alternative";
  }
  if (has(/\b(hard rock|heavy rock)\b/))
    return "hard rock";
  if (has(/\b(funk|boogie|disco|minneapolis sound|p funk)\b/))
    return "funk";
  if (has(/\bpop\b/) || has(/\b(electropop|synthpop|dancepop|power pop|bubblegum|art pop|baroque pop|indie pop|twee pop|chamber pop|sunshine pop|orchestral pop)\b/) || has(/pop/)) {
    return "pop";
  }
  if (has(/\brock\b/))
    return "rock";
  if (has(/\bfolk\b/))
    return "folk";
  if (has(/\b(jazz|bebop|bop|swing|big band|ragtime|gypsy jazz|smooth jazz|acid jazz|free jazz|jazz fusion)\b/))
    return "jazz";
  if (has(/\b(classical|baroque|romantic|romanticism|impressionism|impressionist|opera|operas|operatic|orchestral|orchestra|symphony|symphonic|concerto|sonata|chamber music|choral|medieval|renaissance|gregorian chant|art music|liturgical)\b/)) {
    return "classical";
  }
  if (has(/\b(film score|film scores|soundtrack|original score|score|musical|musicals|show tune|show tunes|video game music|film music|television music)\b/)) {
    return "soundtrack";
  }
  if (has(/\bsinger songwriter\b/) || has(/\bsinger-songwriter\b/))
    return "singer/songwriter";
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
function genreInfoFor(key) {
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
const WIKI_UA = "SongGenreFinder/1.0 (song and genre lookup)";
let wikiNextAt = 0;
let wikiBlockedUntil = 0;
async function wikiFetch(url, accept) {
  if (Date.now() < wikiBlockedUntil)
    return { ok: false, text: "" };
  for (let attempt = 0;attempt < 2; attempt++) {
    const now = Date.now();
    if (wikiNextAt > now)
      await sleep(Math.min(wikiNextAt - now, 1000));
    wikiNextAt = Date.now() + 350;
    try {
      const reqUrl = url.includes("/w/api.php") && !/[?&]origin=/.test(url) ? url + "&origin=*" : url;
      const res = await fetch(reqUrl, {
        headers: { Accept: accept },
        signal: AbortSignal.timeout(7000)
      });
      if (res.ok)
        return { ok: true, text: await res.text() };
      const rateLimited = res.status === 429;
      const retryable = rateLimited || res.status === 500 || res.status === 502 || res.status === 503 || res.status === 504;
      if (!retryable)
        return { ok: true, text: "" };
      if (rateLimited)
        wikiBlockedUntil = Date.now() + 20000;
      if (attempt === 1)
        return { ok: false, text: "" };
      await sleep(rateLimited ? 1200 : 800);
    } catch {
      if (attempt === 1)
        return { ok: false, text: "" };
      await sleep(800);
    }
  }
  return { ok: false, text: "" };
}
async function wikiSearchPages(query) {
  const cacheKey = `wiki:search:${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return { ok: true, pages: cached };
  const res = await wikiFetch("https://en.wikipedia.org/w/rest.php/v1/search/page?limit=5&q=" + encodeURIComponent(query), "application/json");
  if (!res.ok)
    return { ok: false, pages: [] };
  let data = null;
  try {
    data = JSON.parse(res.text);
  } catch {
    data = null;
  }
  const pages = (Array.isArray(data?.pages) ? data.pages : []).map((p) => ({ key: String(p.key || ""), title: String(p.title || "") })).filter((p) => p.key && p.title);
  setCached(cacheKey, pages);
  return { ok: true, pages };
}
async function wikiPagesContent(keys) {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length)
    return { ok: true, pages: {} };
  const cacheKey = `wiki:content:${unique.join("|").toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return { ok: true, pages: cached };
  const titles = unique.map((k) => k.replace(/_/g, " "));
  const url = "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvslots=main&rvprop=content&format=json&formatversion=2&redirects=1&titles=" + encodeURIComponent(titles.join("|"));
  const res = await wikiFetch(url, "application/json");
  if (!res.ok)
    return { ok: false, pages: {} };
  let data = null;
  try {
    data = JSON.parse(res.text);
  } catch {
    data = null;
  }
  const out = {};
  const byTitle = new Map;
  for (const page of data?.query?.pages || []) {
    const title = String(page.title || "");
    const rev = page?.revisions?.[0];
    const content = rev?.slots?.main?.content ?? rev?.content ?? "";
    if (title && typeof content === "string" && content)
      byTitle.set(title, content);
  }
  const redirects = {};
  for (const r of data?.query?.redirects || [])
    redirects[String(r.from)] = String(r.to);
  const normalized = {};
  for (const n of data?.query?.normalized || [])
    normalized[String(n.from)] = String(n.to);
  for (const key of unique) {
    const plain = key.replace(/_/g, " ");
    let title = normalized[plain] || plain;
    if (redirects[title])
      title = redirects[title];
    const content = byTitle.get(title) || byTitle.get(plain) || "";
    if (content)
      out[key] = content;
  }
  if (Object.keys(out).length)
    setCached(cacheKey, out);
  return { ok: true, pages: out };
}
function titleListedInRaw(title, raw) {
  const t = title.trim();
  if (!t)
    return false;
  const esc = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`["“‘']${esc}["”’']|\\|\\s*title\\d+\\s*=\\s*${esc}\\b|\\|\\s*${esc}\\s*=`, "i");
  return re.test(raw);
}
function wikiInfoboxScope(raw) {
  const start = raw.search(/\{\{\s*infobox/i);
  if (start < 0)
    return "";
  return raw.slice(start, start + 12000);
}
function extractInfoboxField(scope, field) {
  const re = new RegExp(`\\|\\s*${field}\\s*=\\s*([^\\n]*(?:\\n(?!\\s*(?:\\||\\}\\}))[^\\n]*)*)`, "i");
  const m = scope.match(re);
  return m ? m[1].trim() : "";
}
function cleanWikiText(value) {
  return value.replace(/<ref[^>]*\/>/gi, " ").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/\{\{/g, " | ").replace(/\}\}/g, " ").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, "$1").replace(/'''?/g, "").replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
function looksClassicalArticle(raw) {
  const categories = raw.match(/\[\[Category:[^\]]+\]\]/gi) || [];
  const names = categories.map((c) => c.replace(/^\[\[Category:/i, "").replace(/\]\]$/, "").toLowerCase());
  if (names.some((c) => /(musical (groups|ensembles|quartets|quintets|trios|duos|sextets|collectives)|bands|musicians|singers|rappers|record producers|record labels|musical artists|supergroups|people from|film music|film scores?|film themes?|film theme songs|television music|television themes?|video game music|soundtrack)/.test(c))) {
    return false;
  }
  return names.some((c) => /(compositions?|classical music|operas?|operettas?|symphonies|concertos?|sonatas?|string quartets|ballets?|chamber music|cantatas?|oratorios?|preludes?|fugues?|etudes?|études?|nocturnes?|waltzes|bagatelles|masses|requiems|lieder|choral music|orchestral music|incidental music)/.test(c));
}
function looksSoundtrackArticle(raw) {
  const categories = raw.match(/\[\[Category:[^\]]+\]\]/gi) || [];
  const names = categories.map((c) => c.replace(/^\[\[Category:/i, "").replace(/\]\]$/, "").toLowerCase());
  if (names.some((c) => /(musical (groups|ensembles|quartets|quintets|trios|duos|sextets|collectives)|bands|musicians|singers|rappers|record producers|record labels|musical artists|supergroups|people from)/.test(c))) {
    return false;
  }
  return names.some((c) => /(film music|film scores?|film themes?|film theme songs|television music|television themes?|television scores?|video game music|video game soundtracks?|soundtracks?|film soundtracks?|music of .* films|music from .* films|music of .* television)/.test(c));
}
const WIKI_TERM_WEIGHTS = [1.15, 0.65, 0.45, 0.32, 0.25, 0.2, 0.18, 0.16];
function wikiGenreVotes(genreField, pageWeight, raw, pageIsArtist) {
  const terms = genreField.split(/[|,;*]+/).map((s) => s.trim()).filter(Boolean);
  const perKey = new Map;
  const order = [];
  let idx = 0;
  const addKey = (key, weight) => {
    if (!GENRES[key] || weight <= 0)
      return;
    if (!perKey.has(key)) {
      perKey.set(key, weight);
      order.push(key);
    } else {
      perKey.set(key, (perKey.get(key) || 0) + weight);
    }
  };
  for (const term of terms) {
    const key = mapGenreTerm(term);
    if (!key)
      continue;
    const w = (WIKI_TERM_WEIGHTS[Math.min(idx, WIKI_TERM_WEIGHTS.length - 1)] || 0.15) * pageWeight;
    idx++;
    if (!perKey.has(key))
      addKey(key, w);
    else
      addKey(key, w * 0.3);
  }
  if (!pageIsArtist && raw) {
    const lead = raw.slice(0, 8000);
    const topKey = order[0] || "";
    const popish = ["pop", "dance", "electronic", "hip-hop/rap", "r&b/soul", "asian", "house", "dance/electronic", "funk"].includes(topKey) || !topKey;
    const hasKPop = /\bk[- ]?pop\b/i.test(lead);
    const hasJPop = /\bj[- ]?pop\b/i.test(lead);
    if ((hasKPop || /\bsouth korean\b/i.test(lead) && popish) && topKey !== "k-pop") {
      addKey("k-pop", (hasKPop ? 1.55 : 1.2) * pageWeight);
    }
    if ((hasJPop || /\bjapanese\b/i.test(lead) && popish) && topKey !== "j-pop") {
      addKey("j-pop", (hasJPop ? 1.55 : 1.2) * pageWeight);
    }
  }
  return order.map((key) => ({ key, weight: perKey.get(key) || 0 }));
}
async function wikipediaSongGenres(title, artist) {
  const cacheKey = `wiki:song:${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  const search = await wikiSearchPages(`${title} ${artist} song`);
  if (!search.ok) {
    if (DEBUG_ANALYZE)
      console.error(`[wiki] ${title} search FAILED`);
    return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  }
  if (!search.pages.length) {
    if (DEBUG_ANALYZE)
      console.error(`[wiki] ${title} no pages`);
    const empty = { votes: [], artistConfirmed: false, pageArtist: "", ok: true };
    setCached(cacheKey, empty);
    return empty;
  }
  const wantTitleNorm = cleanTitle(title);
  const wantArtistVariants = artistVariants(artist).filter((v) => v.length >= 4);
  let result = null;
  const pages = search.pages.slice(0, 4);
  const contentRes = await wikiPagesContent(pages.map((pg) => pg.key));
  if (!contentRes.ok) {
    if (DEBUG_ANALYZE)
      console.error(`[wiki] ${title} content FAILED`);
    return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  }
  const hadFailure = false;
  for (const page of pages) {
    const raw = contentRes.pages[page.key] || "";
    if (!raw)
      continue;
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
    if (DEBUG_ANALYZE) {
      console.error(`  [wiki page] ${page.key} titleMatch=${isTitleMatch} artistPage=${isArtistPage} artist=${mentionsArtist || artistMatchesField} albumKey=${isAlbumKey} genre=${JSON.stringify(genreField.slice(0, 90))} artistField=${JSON.stringify(artistField.slice(0, 50))}`);
    }
    if (isTitleMatch && (mentionsArtist || artistMatchesField)) {
      const pageWeight = isAlbumKey ? 0.7 : 1;
      let votes = [];
      if (genreField)
        votes = wikiGenreVotes(genreField, pageWeight, raw, false);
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
    if (isAlbumKey && !isTitleMatch && mentionsArtist && genreField && titleListedInRaw(title, raw)) {
      const votes = wikiGenreVotes(genreField, 0.8, raw, false);
      if (votes.length) {
        result = { votes, artistConfirmed: false, pageArtist: artistField || "", ok: true };
        break;
      }
    }
    if (isArtistPage || isArtistInfobox && !isTitleMatch && (mentionsArtist || artistMatchesField)) {
      if (genreField) {
        const votes = wikiGenreVotes(genreField, 0.55, raw, true);
        if (votes.length) {
          result = { votes, artistConfirmed: false, pageArtist: artistField || "", ok: true };
          break;
        }
      }
    }
    if (!isTitleMatch && !isArtistPage && !isArtistInfobox && mentionsTitle && mentionsArtist && looksClassicalArticle(raw)) {
      result = { votes: [{ key: "classical", weight: 1.5 }], artistConfirmed: false, pageArtist: "", ok: true };
      break;
    }
  }
  if (DEBUG_ANALYZE) {
    console.error(`[wiki] ${title} searchOk=${search.ok} pages=${search.pages.map((p) => p.key).join(", ")} hadFailure=${hadFailure} result=${result ? JSON.stringify(result.votes) : "none"}`);
  }
  if (!result && hadFailure)
    return { votes: [], artistConfirmed: false, pageArtist: "", ok: false };
  result = result || { votes: [], artistConfirmed: false, pageArtist: "", ok: true };
  setCached(cacheKey, result);
  return result;
}
async function deezerSearchTracks(query, limit = 25) {
  const cacheKey = `dz:search:${limit}:${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/search/track?q=${encodeURIComponent(query)}&limit=${limit}`);
    const list = Array.isArray(data?.data) ? data.data.filter((t) => t && t.id && t.title && t.artist?.name) : [];
    if (list.length)
      setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}
async function deezerArtists(query) {
  const cacheKey = `dz:artists:${query.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=5`);
    const list = (Array.isArray(data?.data) ? data.data : []).map((a) => ({ id: Number(a.id), name: String(a.name || "") })).filter((a) => a.id && a.name);
    if (list.length)
      setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}
async function deezerArtistTop(id) {
  const cacheKey = `dz:top:${id}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/top?limit=100`);
    const list = Array.isArray(data?.data) ? data.data : [];
    if (list.length)
      setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}
async function deezerAlbumInfo(id) {
  const cacheKey = `dz:album:${id}`;
  const cached = getCached(cacheKey);
  if (cached !== undefined)
    return cached;
  try {
    const d = await deezerFetch(`https://api.deezer.com/album/${id}`);
    if (!d || d.error || !d.id) {
      setCached(cacheKey, null);
      return null;
    }
    const genreId = d.genres?.data?.[0]?.id ?? d.genre_id;
    const info = {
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
async function deezerArtistAlbumTracks(id) {
  const cacheKey = `dz:catalogue:${id}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/albums?limit=30`);
    const albums = (Array.isArray(data?.data) ? data.data : []).slice(0, 8);
    const batches = await Promise.all(albums.map(async (a) => {
      try {
        const info = await deezerAlbumInfo(Number(a.id));
        const tl = await deezerFetch(`https://api.deezer.com/album/${a.id}/tracks?limit=100`);
        const list = Array.isArray(tl?.data) ? tl.data : [];
        return list.map((t) => ({
          ...t,
          album: {
            id: Number(a.id),
            title: String(a.title || info?.title || ""),
            cover_big: info?.artwork || "",
            cover_medium: info?.artwork || ""
          }
        }));
      } catch {
        return [];
      }
    }));
    const tracks = batches.flat().filter((t) => t && t.id && t.title && t.artist?.name);
    if (tracks.length)
      setCached(cacheKey, tracks);
    return tracks;
  } catch {
    return [];
  }
}
async function deezerRelatedArtists(id) {
  const cacheKey = `dz:related:${id}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  try {
    const data = await deezerFetch(`https://api.deezer.com/artist/${id}/related?limit=10`);
    const list = (Array.isArray(data?.data) ? data.data : []).map((a) => ({ id: Number(a.id), name: String(a.name || "") })).filter((a) => a.id && a.name);
    if (list.length)
      setCached(cacheKey, list);
    return list;
  } catch {
    return [];
  }
}
function deezerTrackToRecommendation(t) {
  const album = t.album || {};
  return {
    title: String(t.title_short || t.title || ""),
    artist: String(t.artist?.name || ""),
    album: String(album.title || ""),
    artwork: String(album.cover_big || album.cover_xl || album.cover_medium || album.cover || ""),
    preview: String(t.preview || ""),
    link: String(t.link || (t.id ? `https://www.deezer.com/track/${t.id}` : ""))
  };
}
async function deezerChart(genreId) {
  const cacheKey = `dz:chart:${genreId}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  const data = await deezerFetch(`https://api.deezer.com/chart/${genreId}/tracks?limit=100`);
  if (!data)
    return [];
  const tracks = Array.isArray(data?.data) ? data.data : [];
  const list = tracks.filter((t) => t && t.id && t.title && t.artist?.name).map((t) => deezerTrackToRecommendation(t));
  setCached(cacheKey, list);
  return list;
}
function bigArtwork(url) {
  return (url || "").replace("100x100bb", "600x600bb");
}
let itunesBlockedUntil = 0;
async function itunesJson(url) {
  if (Date.now() < itunesBlockedUntil)
    return null;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(8000)
    });
    if (res.status === 403 || res.status === 429) {
      itunesBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (!res.ok)
      return null;
    return await res.json();
  } catch {
    return null;
  }
}
let itunesLookupBlockedUntil = 0;
async function itunesLookupJson(url) {
  if (Date.now() < itunesLookupBlockedUntil)
    return null;
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000)
    });
    if (res.status === 403 || res.status === 429) {
      itunesLookupBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (!res.ok)
      return null;
    return await res.json();
  } catch {
    return null;
  }
}
async function itunesAlbumTracksByUpc(upc) {
  const clean = String(upc || "").replace(/[^0-9]/g, "");
  if (!clean)
    return [];
  const cacheKey = `itunes:upc:${clean}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  const data = await itunesLookupJson(`https://itunes.apple.com/lookup?upc=${encodeURIComponent(clean)}&entity=song&limit=200&country=US`);
  if (!data)
    return [];
  const list = (Array.isArray(data.results) ? data.results : []).filter((r) => r && r.wrapperType === "track" && r.trackName && r.artistName);
  if (list.length)
    setCached(cacheKey, list);
  return list;
}
async function searchItunes(title, artist) {
  const term = `${title} ${artist}`.trim();
  const cacheKey = `itunes:search:${term.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  const data = await itunesJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&limit=25&country=US`);
  if (!data)
    return [];
  const results = Array.isArray(data.results) ? data.results : [];
  if (results.length)
    setCached(cacheKey, results);
  return results;
}
async function searchItunesArtistSongs(artist) {
  const cacheKey = `itunes:artist:${artist.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached)
    return cached;
  if (Date.now() < itunesBlockedUntil)
    return [];
  const data = await itunesJson(`https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&entity=musicArtist&limit=5&country=US`);
  if (!data)
    return [];
  const artists = Array.isArray(data.results) ? data.results : [];
  const ids = artists.filter((a) => a.artistId && artistSimilarity(artist, a.artistName || "") >= 0.75).slice(0, 3).map((a) => a.artistId);
  const tracks = [];
  for (const id of ids) {
    const lookup = await itunesJson(`https://itunes.apple.com/lookup?id=${id}&entity=song&limit=200&country=US`);
    if (!lookup)
      continue;
    const list = Array.isArray(lookup.results) ? lookup.results : [];
    for (const t of list)
      if (t.trackName && t.artistName)
        tracks.push(t);
  }
  if (tracks.length)
    setCached(cacheKey, tracks);
  return tracks;
}
function genreFamilyKeys(key) {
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
async function itunesGenreRecommendations(genreKey, fallbackName) {
  const cacheKey = `itunes:genre:${genreKey}`;
  let results = getCached(cacheKey);
  if (!results) {
    if (Date.now() < itunesBlockedUntil)
      return [];
    const term = genreKey === "holiday" ? "christmas songs" : fallbackName;
    const data = await itunesJson(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&media=music&limit=50&country=US`);
    if (!data)
      return [];
    results = Array.isArray(data.results) ? data.results : [];
    if (!results.length)
      return [];
    setCached(cacheKey, results);
  }
  const accepted = genreFamilyKeys(genreKey);
  const out = [];
  for (const t of results || []) {
    if (!t.trackName || !t.artistName)
      continue;
    const key = genreKeyFromApple(t.primaryGenreName || "");
    if (!accepted.includes(key))
      continue;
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
const HOLIDAY_TITLE = /(christmas|xmas|santa|saint nick|jingle|mistletoe|noel|navidad|sleigh|reindeer|wonderland|silent night|holy night|feliz|hanukkah|rudolph|frosty|drummer boy|merry|new year|let it snow|cold outside|most wonderful time|joy to the world|come all ye|o come|hark|away in a manger|deck the halls|we wish you|angels we have|good king|god rest|o little town|jolly|ho ho|underneath the tree|winter song|baby it)/;
function dedupeRecommendations(list, excludeArtist, excludeTitle, genreKey) {
  const seen = new Set;
  const perArtist = new Map;
  const out = [];
  const allowHoliday = genreKey === "holiday" || genreKey === "christmas";
  for (const r of list) {
    if (!r.title || !r.artist)
      continue;
    if (!allowHoliday && HOLIDAY_TITLE.test(normalizeText(r.title)))
      continue;
    const key = `${normalizeText(r.title)}|${normalizeText(r.artist)}`;
    if (seen.has(key))
      continue;
    if (titleSimilarity(excludeTitle, r.title) >= 0.7 && artistSimilarity(excludeArtist, r.artist) >= 0.5)
      continue;
    if (titleSimilarity(excludeTitle, r.title) >= 0.9)
      continue;
    const artistKey = normalizeText(r.artist).replace(/^the\s+/, "");
    const count = perArtist.get(artistKey) || 0;
    if (count >= 2)
      continue;
    perArtist.set(artistKey, count + 1);
    seen.add(key);
    out.push(r);
  }
  return out;
}
async function deezerRelatedRecommendations(artistIds, exclude) {
  if (!artistIds.length)
    return [];
  const relLists = await Promise.all(artistIds.slice(0, 2).map((id) => deezerRelatedArtists(id)));
  const seenIds = new Set(artistIds);
  const artists = [];
  for (const list of relLists) {
    for (const a of list) {
      if (seenIds.has(a.id))
        continue;
      seenIds.add(a.id);
      artists.push(a);
      if (artists.length >= 10)
        break;
    }
    if (artists.length >= 10)
      break;
  }
  const selected = artists.slice(0, 8);
  const topLists = await Promise.all(selected.map((a) => deezerArtistTop(a.id)));
  const out = [];
  for (const list of topLists) {
    for (const t of list.slice(0, 12)) {
      const rec = deezerTrackToRecommendation(t);
      if (rec.title && rec.artist)
        out.push(rec);
    }
  }
  return out;
}
async function deezerHolidayRecommendations() {
  const tracks = await deezerSearchTracks("christmas songs", 50);
  const positive = /(christmas|xmas|santa|jingle|mistletoe|noel|navidad|sleigh|reindeer|wonderland|silent night|holy night|feliz|rudolph|frosty|drummer boy|merry|let it snow|winter wonderland|holly|jolly|ho ho|snow)/;
  return tracks.filter((t) => positive.test(normalizeText(String(t.title || "")))).map((t) => deezerTrackToRecommendation(t));
}
function titleArtistCredits(title) {
  const m = title.match(/\b(?:feat\.?|ft\.?|featuring|with)\s+([^\(\)\[\]]+)/i);
  if (!m)
    return "";
  return m[1].replace(/\s*[-\u2013\u2014].*$/, "").trim();
}
function makeItunesCandidate(t) {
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
function makeDeezerCandidate(t) {
  const album = t.album || {};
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
async function handleAnalyze(title, artist) {
  const analysisKey = `analyze:${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cachedResult = getCached(analysisKey);
  if (cachedResult)
    return cachedResult;
  const candidates = [];
  const seen = new Set;
  let bestSuggestion = null;
  const consider = (c) => {
    if (!c.title || !c.artist)
      return;
    const key = `${c.source}:${c.id || c.title + "|" + c.artist}`;
    if (seen.has(key))
      return;
    seen.add(key);
    c.titleSim = titleSimilarity(title, c.title);
    c.artistSim = artistSimilarity(artist, c.artist);
    const leadArtist = c.artist.split(/\s*(?:,|&|;|\+| x | × | feat\.? | ft\.? | featuring | with | and )\s*/i)[0].trim();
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
    const isJunk = !!junkInTitle && !wantNorm.includes(junkInTitle[1]) || !!junkInArtist && !wantNorm.includes(junkInArtist[1]);
    const m = titleNorm.match(VARIANT_WORDS);
    let penalty = 1;
    if (m && !wantNorm.includes(m[1]))
      penalty *= 0.78;
    if (isJunk)
      penalty *= 0.4;
    if (creditOnly)
      penalty *= 0.8;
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
  const acceptAll = (list) => list.forEach(consider);
  const [itunesTracks, dzPrimary] = await Promise.all([
    searchItunes(title, artist).catch(() => []),
    deezerSearchTracks(`${title} ${artist}`, 25)
  ]);
  acceptAll(dzPrimary.map(makeDeezerCandidate));
  acceptAll(itunesTracks.map(makeItunesCandidate));
  if (!hasAccepted()) {
    const dzTitleOnly = await deezerSearchTracks(title, 25);
    acceptAll(dzTitleOnly.map(makeDeezerCandidate));
  }
  if (!hasAccepted()) {
    const artists = await deezerArtists(artist);
    const matched = artists.filter((a) => artistSimilarity(artist, a.name) >= 0.75).slice(0, 2);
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
  const wikiPromise = wikipediaSongGenres(title, artist).catch(() => ({ votes: [], artistConfirmed: false, ok: false }));
  let accepted = candidates.filter((c) => c.accepted);
  if (!accepted.length) {
    const wikiCheck = await wikiPromise;
    if (wikiCheck.artistConfirmed) {
      const junk = /\b(karaoke|tribute|made famous|made popular|originally performed|originally sung|in the style of|instrumental|cover band)\b/;
      const pageArtist = wikiCheck.pageArtist || "";
      const titleMatches = candidates.filter((c) => c.titleSim >= 0.88 && !junk.test(normalizeText(c.title)) && !junk.test(normalizeText(c.artist))).sort((a, b) => {
        if (pageArtist) {
          const aMatch = artistSimilarity(pageArtist, a.artist);
          const bMatch = artistSimilarity(pageArtist, b.artist);
          if (Math.abs(bMatch - aMatch) > 0.05)
            return bMatch - aMatch;
        }
        if (Math.abs(b.score - a.score) > 0.000000001)
          return b.score - a.score;
        if (a.variant !== b.variant)
          return a.variant ? 1 : -1;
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
        suggestion: bestSuggestion && bestSuggestion.titleSim >= 0.72 ? bestSuggestion.label : null
      }
    };
  }
  const primaryAccepted = accepted.filter((c) => !c.creditOnly);
  const creditedAccepted = accepted.filter((c) => c.creditMatch);
  const votePool = primaryAccepted.length ? primaryAccepted : creditedAccepted.length ? creditedAccepted : accepted;
  const albumInfoMap = new Map;
  const dzByAlbum = new Map;
  for (const c of votePool) {
    if (c.source !== "deezer" || !c.deezerAlbumId)
      continue;
    const prev = dzByAlbum.get(c.deezerAlbumId);
    if (prev === undefined || c.score > prev)
      dzByAlbum.set(c.deezerAlbumId, c.score);
  }
  const albumIds = [...dzByAlbum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id]) => id);
  const [wikiResult, albumInfos] = await Promise.all([
    wikiPromise,
    Promise.all(albumIds.map(async (id) => ({ id, info: await deezerAlbumInfo(id) })))
  ]);
  for (const { id, info } of albumInfos)
    albumInfoMap.set(id, info);
  const hasItunesGenre = votePool.some((c) => c.source === "itunes" && genreKeyFromApple(c.itunesGenre || ""));
  if (!hasItunesGenre) {
    const bestByAlbum = new Map;
    for (const c of votePool) {
      if (c.source !== "deezer" || !c.deezerAlbumId)
        continue;
      const prev = bestByAlbum.get(c.deezerAlbumId);
      if (!prev || c.score > prev.score)
        bestByAlbum.set(c.deezerAlbumId, c);
    }
    await Promise.all(albumIds.map(async (albumId) => {
      const info = albumInfoMap.get(albumId);
      if (!info?.upc)
        return;
      const tracks = await itunesAlbumTracksByUpc(info.upc);
      if (!tracks.length)
        return;
      const target = bestByAlbum.get(albumId);
      if (!target)
        return;
      let bestTrack = null;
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
      if (bestTrack?.primaryGenreName)
        target.appleGenre = bestTrack.primaryGenreName.trim();
    }));
  }
  const votes = new Map;
  const support = new Map;
  const voteOrder = [];
  const addVote = (key, weight, count = 1) => {
    if (!key || !GENRES[key] || weight <= 0)
      return;
    if (!votes.has(key)) {
      votes.set(key, 0);
      support.set(key, 0);
      voteOrder.push(key);
    }
    votes.set(key, (votes.get(key) || 0) + weight);
    support.set(key, (support.get(key) || 0) + count);
  };
  const sourceWeightForScores = (scores, scale) => {
    if (!scores.length)
      return 0;
    const sorted = [...scores].sort((a, b) => b - a);
    const best = sorted[0];
    const others = sorted.slice(1).reduce((a, b) => a + b, 0);
    return scale * (0.7 * best + 0.3 * Math.min(1, others / 2));
  };
  {
    const byGenre = new Map;
    for (const c of votePool) {
      const rawGenre = c.source === "itunes" ? c.itunesGenre || "" : c.appleGenre || "";
      if (!rawGenre)
        continue;
      const key = genreKeyFromApple(rawGenre);
      if (!key || !GENRES[key])
        continue;
      const arr = byGenre.get(key) || [];
      arr.push(c.score);
      byGenre.set(key, arr);
    }
    for (const [key, scores] of byGenre)
      addVote(key, sourceWeightForScores(scores, 1), scores.length);
  }
  for (const v of wikiResult.votes)
    addVote(v.key, v.weight, 1);
  {
    const byGenre = new Map;
    for (const [albumId, bestScore] of dzByAlbum) {
      const info = albumInfoMap.get(albumId);
      if (!info?.genreKey)
        continue;
      const key = info.genreKey;
      if (!GENRES[key])
        continue;
      const arr = byGenre.get(key) || [];
      arr.push(bestScore);
      byGenre.set(key, arr);
    }
    for (const [key, scores] of byGenre)
      addVote(key, sourceWeightForScores(scores, 0.6), scores.length);
  }
  if (DEBUG_ANALYZE) {
    console.error(`[analyze] ${title} — ${artist}`);
    console.error("  accepted:", JSON.stringify(accepted.map((c) => ({
      src: c.source,
      title: c.title,
      artist: c.artist,
      score: Math.round(c.score * 100) / 100,
      variant: c.variant,
      g: c.source === "itunes" ? c.itunesGenre : albumInfoMap.get(c.deezerAlbumId || 0)?.genreKey || ""
    }))));
    console.error("  votes:", JSON.stringify(voteOrder.map((k) => `${k}=${(votes.get(k) || 0).toFixed(2)}`)));
  }
  if ((votes.get("classical") || 0) < 1.2) {
    const COMPOSER_NAMES = /\b(debussy|beethoven|mozart|bach|chopin|vivaldi|tchaikovsky|pachelbel|brahms|liszt|schubert|handel|haydn|wagner|verdi|ravel|satie|grieg|dvorak|mahler|prokofiev|rachmaninoff|stravinsky|schumann|mendelssohn|elgar|holst|puccini|rossini|telemann|scarlatti|albinoni|boccherini|corelli|purcell|monteverdi|palestrina|byrd|saint saens|faure|sibelius|shostakovich|bartok|smetana|paganini|albeniz|granados|rodrigo|tarrega)\b/;
    if (accepted.some((c) => COMPOSER_NAMES.test(normalizeText(c.artist))))
      addVote("classical", 1.6, 1);
  }
  const HOLIDAY_TITLE_BOOST = /\b(christmas|xmas|navidad|noel|jingle bell|jingle bells|santa claus|mistletoe|feliz|silent night|holy night|rudolph|frosty|let it snow|white christmas|last christmas|winter wonderland)\b/;
  if (HOLIDAY_TITLE_BOOST.test(normalizeText(title)))
    addVote("holiday", 1.5);
  let genreKey = "";
  let winWeight = 0;
  let winSupport = 0;
  for (const key of voteOrder) {
    const w = votes.get(key) || 0;
    const sCount = support.get(key) || 0;
    if (w > winWeight + 0.000000001 || Math.abs(w - winWeight) <= 0.000000001 && sCount > winSupport) {
      winWeight = w;
      winSupport = sCount;
      genreKey = key;
    }
  }
  const genreInfo = genreInfoFor(genreKey);
  const genreName = genreInfo.name;
  const candidateGenre = (c) => {
    if (c.source === "itunes")
      return genreKeyFromApple(c.itunesGenre || "");
    if (c.appleGenre)
      return genreKeyFromApple(c.appleGenre);
    if (c.deezerAlbumId)
      return albumInfoMap.get(c.deezerAlbumId)?.genreKey || "";
    return "";
  };
  const pool = accepted.slice();
  const wantArtistNorm = normalizeText(artist);
  pool.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.000000001)
      return b.score - a.score;
    if (a.variant !== b.variant)
      return a.variant ? 1 : -1;
    const aExact = normalizeText(a.artist) === wantArtistNorm ? 1 : 0;
    const bExact = normalizeText(b.artist) === wantArtistNorm ? 1 : 0;
    if (aExact !== bExact)
      return bExact - aExact;
    if (a.creditMatch !== b.creditMatch)
      return a.creditMatch ? -1 : 1;
    const aMain = artistSimilarity(artist, a.artist);
    const bMain = artistSimilarity(artist, b.artist);
    if (Math.abs(bMain - aMain) > 0.05)
      return bMain - aMain;
    const aGenre = genreKey && candidateGenre(a) === genreKey ? 1 : 0;
    const bGenre = genreKey && candidateGenre(b) === genreKey ? 1 : 0;
    if (aGenre !== bGenre)
      return bGenre - aGenre;
    if (a.source !== b.source)
      return a.source === "itunes" ? -1 : 1;
    return 0;
  });
  const best = pool[0];
  if (best.source === "deezer" && best.deezerAlbumId) {
    let info = albumInfoMap.get(best.deezerAlbumId);
    if (info === undefined) {
      info = await deezerAlbumInfo(best.deezerAlbumId);
      albumInfoMap.set(best.deezerAlbumId, info);
    }
    if (info) {
      if (!best.album && info.title)
        best.album = info.title;
      if (info.artwork)
        best.artwork = info.artwork;
      if (!best.releaseDate && info.releaseDate)
        best.releaseDate = info.releaseDate;
    }
  }
  let recs = [];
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
    } catch {}
  }
  if (recs.length < 8) {
    const artistIds = [];
    const pushId = (id) => {
      if (id && !artistIds.includes(id))
        artistIds.push(id);
    };
    if (best.source === "deezer")
      pushId(best.deezerArtistId);
    for (const c of accepted)
      if (c.source === "deezer")
        pushId(c.deezerArtistId);
    if (!artistIds.length) {
      const found = await deezerArtists(artist);
      const match = found.find((a) => artistSimilarity(artist, a.name) >= 0.75);
      if (match)
        pushId(match.id);
    }
    try {
      const more = await deezerRelatedRecommendations(artistIds, { title: best.title, artist: best.artist });
      recs = dedupeRecommendations([...recs, ...more], best.artist, best.title, genreKey);
    } catch {}
  }
  if (recs.length < 8 && genreKey === "holiday") {
    try {
      const more = await deezerHolidayRecommendations();
      recs = dedupeRecommendations([...recs, ...more], best.artist, best.title, genreKey);
    } catch {}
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
  if (wikiResult.ok !== false)
    setCached(analysisKey, result);
  return result;
}


  // Returns { status: 200, body: {...} } or { status: 404, body: { error, suggestion } }.
  window.analyzeSong = function (title, artist) {
    return handleAnalyze(String(title || ""), String(artist || ""));
  };
})();
