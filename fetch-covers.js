import fs from "fs";
import path from "path";
import fetch from "node-fetch";
import dotenv from "dotenv";

// Load .env if exists (local dev)
const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
}

// Validate all input before contacting Spotify or changing output files.
function parseAlbumData(raw) {
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data) || !Object.keys(data).length) {
    throw new Error("album_data must be a nonempty object");
  }
  for (const [year, entries] of Object.entries(data)) {
    if (!/^\d{4}$/.test(year) || !Array.isArray(entries) || !entries.length ||
        entries.some((entry) => typeof entry !== "string" || !entry.trim())) {
      throw new Error(`Invalid album data for year ${year}`);
    }
  }
  return data;
}

const CLIENT_ID = process.env.SPOTIFY_CLIENT_ID;
const CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET;

const JSON_FOLDER = path.join("docs", "json");
if (!fs.existsSync(JSON_FOLDER)) fs.mkdirSync(JSON_FOLDER);

// Cache-bust token used when writing out cover URLs (one value per run)
const CACHE_BUST = Date.now();
function cacheBustUrl(url) {
  if (!url) return url;
  return url + (url.includes("?") ? "&" : "?") + "v=" + CACHE_BUST;
}

// ---------------- Local text list (optional) ----------------
function getLocalAlbums(year) {
  try {
    const filePath = path.join(process.cwd(), "albums", `${year}.txt`);
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, "utf8");
    const lines = raw
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (lines.length) {
      console.log(`📄 Using local list: albums/${year}.txt (${lines.length} entries)`);
    }
    return lines;
  } catch (err) {
    console.error(`Failed to read local list for year ${year}:`, err);
    return [];
  }
}

// ---------------- Spotify Auth ----------------
async function getAccessToken() {
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization:
        "Basic " + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error("Failed to get Spotify access token");
  return (await res.json()).access_token;
}

// ---------------- Spotify Search ----------------
async function searchAlbum(token, query, year) {
  // Spotify search query with year filter
  const searchQuery = `${query} year:${year}`;

  const url = `https://api.spotify.com/v1/search?q=${encodeURIComponent(
    searchQuery
  )}&type=album&limit=10`; // fetch more results to prioritize

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;

  const data = await res.json();
  if (!data.albums.items.length) return null;

  // Prefer album or ep over single
  const preferred = data.albums.items.find(
    (a) => a.album_type === "album" || a.album_type === "ep"
  ) || data.albums.items[0]; // fallback to first if none match

  return {
    name: preferred.name,
    artist: preferred.artists.map((a) => a.name).join(", "),
    cover: cacheBustUrl(preferred.images?.[0]?.url || ""),
    url: preferred.external_urls.spotify,
  };
}



// ---------------- Main ----------------
async function generateYearJson(year, albumsList) {
  const token = await getAccessToken();
  const albums = [];

  for (const entry of albumsList) {
    try {
      const album = await searchAlbum(token, entry, year); // pass the year here
      if (album) {
        albums.push(album);
        console.log(`✅ Found: ${entry}`);
      } else {
        console.log(`❌ Skipped (not found): ${entry}`);
      }
    } catch (err) {
      console.error(`Error fetching ${entry}:`, err);
    }
  }


  if (!albums.length) throw new Error(`No Spotify results for ${year}; existing output retained`);
  fs.writeFileSync(path.join(JSON_FOLDER, `${year}.json`), JSON.stringify(albums, null, 2));
  console.log(`\n✨ Generated json/${year}.json with ${albums.length} albums`);

  // Update lastupdated.txt
  const now = new Date();
  const formatted = now
    .toLocaleString("en-GB", { hour12: false }) // dd/mm/yyyy, HH:MM:SS
    .replace(",", ""); // remove the comma from locale string

  fs.writeFileSync(path.join(process.cwd(), "docs/lastupdated.txt"), formatted);
  console.log(`📝 Updated lastupdated.txt -> ${formatted}`);

}

async function main() {
  let data;
  if (process.env.ALBUM_DATA !== undefined && process.env.ALBUM_DATA !== "") {
    data = parseAlbumData(process.env.ALBUM_DATA);
  } else {
    const years = process.argv.slice(2);
    if (!years.length || years.some((year) => !/^\d{4}$/.test(year))) {
      throw new Error("Usage: node fetch-covers.js <four-digit-year> [year ...], or set ALBUM_DATA");
    }
    data = {};
    for (const year of years) {
      const entries = getLocalAlbums(year);
      if (!entries.length) throw new Error(`No nonblank local list for ${year}`);
      data[year] = entries;
    }
  }
  if (!CLIENT_ID || !CLIENT_SECRET) throw new Error("Missing Spotify credentials in environment variables");
  for (const [year, entries] of Object.entries(data)) await generateYearJson(year, entries);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
