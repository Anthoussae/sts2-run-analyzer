const fs = require("fs/promises");
const path = require("path");

const API_BASE = "https://spire-codex.com/api";

async function fetchJson(url) {
  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`GET ${url} failed with status ${res.status}`);
  }

  return res.json();
}

async function fetchList(url) {
  const data = await fetchJson(url);

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(`GET ${url} did not return a non-empty list`);
  }

  return data;
}

// New heroes and cards show up in the beta dataset before the default one.
async function fetchBetaList(entity) {
  try {
    const { beta_version: betaVersion } = await fetchJson(
      `${API_BASE}/beta/version`,
    );

    if (!betaVersion) return { version: null, items: [] };

    const items = await fetchList(
      `${API_BASE}/${entity}?version=${encodeURIComponent(betaVersion)}`,
    );

    return { version: betaVersion, items };
  } catch (error) {
    console.warn(`No beta ${entity} data used: ${error.message}`);
    return { version: null, items: [] };
  }
}

async function readExistingList(filePath) {
  try {
    const data = JSON.parse(await fs.readFile(filePath, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch (error) {
    return [];
  }
}

function countBy(items, key) {
  const counts = {};

  for (const item of items) {
    const value = item[key] ?? "unknown";
    counts[value] = (counts[value] || 0) + 1;
  }

  return counts;
}

// Downloads one entity list ("cards" or "relics") and writes it to outFile.
// Entries are merged by id: beta wins over stable, which wins over what is
// already in the file. Keeping the old entries means cards and relics that
// were later removed from the game still resolve in older run files.
async function fetchMerged(entity, outFile, classKey) {
  const filePath = path.join(__dirname, outFile);

  const stable = await fetchList(`${API_BASE}/${entity}`);
  const beta = await fetchBetaList(entity);
  const existing = await readExistingList(filePath);

  const merged = new Map();

  for (const list of [existing, stable, beta.items]) {
    for (const item of list) {
      if (item && item.id) merged.set(item.id, item);
    }
  }

  const result = [...merged.values()].sort((a, b) => a.id.localeCompare(b.id));

  await fs.writeFile(filePath, JSON.stringify(result, null, 2));

  console.log(
    `${entity}: ${result.length} written to ${outFile}`,
    `(stable ${stable.length}, beta ${beta.version || "none"} ${beta.items.length}, previously ${existing.length})`,
  );
  console.log(`${entity} by ${classKey}:`, countBy(result, classKey));
}

module.exports = { fetchMerged };
