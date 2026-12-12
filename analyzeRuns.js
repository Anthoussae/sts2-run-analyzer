const fs = require("fs");
const path = require("path");

function loadJsonFile(filename) {
  const fullPath = path.join(__dirname, filename);
  return JSON.parse(fs.readFileSync(fullPath, "utf8"));
}

const cardsData = loadJsonFile("cards.json");
const relicsData = loadJsonFile("relics.json");

function normalizeCardId(id) {
  if (!id || typeof id !== "string") return null;
  return id.replace(/^CARD\./, "").toLowerCase();
}

function normalizeRelicId(id) {
  if (!id || typeof id !== "string") return null;
  return id.replace(/^RELIC\./, "").toLowerCase();
}

const IMAGE_HOST = "https://spire-codex.com";

// Image paths in the bundled data are either absolute or relative to the
// site they were downloaded from.
function toAbsoluteImageUrl(url) {
  if (!url || typeof url !== "string") return null;
  return url.startsWith("/") ? IMAGE_HOST + url : url;
}

function formatCardCost(cardMeta) {
  if (!cardMeta) return null;
  if (cardMeta.is_x_cost) return "X";
  // Unplayable cards are stored with a negative cost.
  if (typeof cardMeta.cost !== "number" || cardMeta.cost < 0) return null;
  return cardMeta.cost;
}

const cardLookup = Object.fromEntries(
  cardsData.map((card) => [normalizeCardId(card.id), card]),
);

const relicLookup = Object.fromEntries(
  relicsData.map((relic) => [normalizeRelicId(relic.id), relic]),
);

function countWinsAndLosses(parsedRuns) {
  let wins = 0;
  let losses = 0;
  let skipped = 0;

  for (const parsedRun of parsedRuns) {
    if (!parsedRun.parseSucceeded || !parsedRun.runData) {
      skipped++;
      continue;
    }

    if (parsedRun.runData.win === true) {
      wins++;
    } else {
      losses++;
    }
  }

  return {
    wins,
    losses,
    totalResolvedRuns: wins + losses,
    skipped,
    winRate:
      wins + losses > 0 ? Math.round((wins / (wins + losses)) * 100) / 100 : 0,
  };
}

function countRunsByCharacter(parsedRuns) {
  const characterStats = {};
  let skipped = 0;

  for (const parsedRun of parsedRuns) {
    if (!parsedRun.parseSucceeded || !parsedRun.runData) {
      skipped++;
      continue;
    }

    const runData = parsedRun.runData;
    const characterId = runData.players?.[0]?.character;

    if (!characterId) {
      skipped++;
      continue;
    }

    if (!characterStats[characterId]) {
      characterStats[characterId] = {
        total: 0,
        wins: 0,
      };
    }

    characterStats[characterId].total++;

    if (runData.win === true) {
      characterStats[characterId].wins++;
    }
  }

  // optional: compute winRate per character
  for (const characterId in characterStats) {
    const stats = characterStats[characterId];
    stats.winRate =
      stats.total > 0 ? Math.round((stats.wins / stats.total) * 100) / 100 : 0;
  }

  return {
    counts: characterStats,
    skipped,
  };
}

function countRelicStats(parsedRuns) {
  const relicStats = {};
  let skipped = 0;

  for (const parsedRun of parsedRuns) {
    if (!parsedRun.parseSucceeded || !parsedRun.runData) {
      skipped++;
      continue;
    }

    const runData = parsedRun.runData;
    const relics = runData.players?.[0]?.relics;

    if (!Array.isArray(relics)) {
      skipped++;
      continue;
    }

    const didWin = runData.win === true;

    // Count each relic at most once per run
    const uniqueRelicIds = new Set(
      relics.map((relic) => relic?.id).filter(Boolean),
    );

    for (const relicId of uniqueRelicIds) {
      if (!relicStats[relicId]) {
        const normalizedRelicId = normalizeRelicId(relicId);
        const relicMeta = relicLookup[normalizedRelicId];

        relicStats[relicId] = {
          relicId,
          relicName: relicMeta?.name || relicId,
          relicClass: relicMeta?.pool || null,
          relicRarity: relicMeta?.rarity || null,
          imageUrl: toAbsoluteImageUrl(relicMeta?.image_url),
          description: relicMeta?.description || null,
          timesObtained: 0,
          timesObtainedInAWinningRun: 0,
        };
      }

      relicStats[relicId].timesObtained++;

      if (didWin) {
        relicStats[relicId].timesObtainedInAWinningRun++;
      }
    }
  }

  const relicList = Object.values(relicStats)
    .map((stats) => ({
      ...stats,
      winPct:
        stats.timesObtained > 0
          ? Math.round(
              (stats.timesObtainedInAWinningRun / stats.timesObtained) * 10000,
            ) / 100
          : 0,
    }))
    .sort((a, b) => {
      if (b.winPct !== a.winPct) return b.winPct - a.winPct;
      if (b.timesObtained !== a.timesObtained) {
        return b.timesObtained - a.timesObtained;
      }
      return a.relicName.localeCompare(b.relicName);
    });

  return {
    relics: relicList,
    skipped,
  };
}

function countCardStats(parsedRuns) {
  const cardStats = {};
  let skipped = 0;

  for (const parsedRun of parsedRuns) {
    if (!parsedRun.parseSucceeded || !parsedRun.runData) {
      skipped++;
      continue;
    }

    const runData = parsedRun.runData;
    const deck = runData.players?.[0]?.deck;

    if (!Array.isArray(deck)) {
      skipped++;
      continue;
    }

    const didWin = runData.win === true;

    // Count each card at most once per run
    const uniqueCardIds = new Set(deck.map((card) => card?.id).filter(Boolean));

    for (const cardId of uniqueCardIds) {
      if (!cardStats[cardId]) {
        const normalizedCardId = normalizeCardId(cardId);
        const cardMeta = cardLookup[normalizedCardId];

        cardStats[cardId] = {
          cardId,
          cardName: cardMeta?.name || cardId,
          cardClass: cardMeta?.color || null,
          cardType: cardMeta?.type || null,
          cardRarity: cardMeta?.rarity || null,
          cardCost: formatCardCost(cardMeta),
          // Full rendered card. Missing for some cards, in which case the
          // page falls back to the art plus the description text.
          imageUrl: toAbsoluteImageUrl(cardMeta?.image_url_card),
          artUrl: toAbsoluteImageUrl(cardMeta?.image_url),
          description: cardMeta?.description || null,
          timesObtained: 0,
          timesObtainedInAWinningRun: 0,
        };
      }

      cardStats[cardId].timesObtained++;

      if (didWin) {
        cardStats[cardId].timesObtainedInAWinningRun++;
      }
    }
  }

  const cardList = Object.values(cardStats)
    .map((stats) => ({
      ...stats,
      winPct:
        stats.timesObtained > 0
          ? Math.round(
              (stats.timesObtainedInAWinningRun / stats.timesObtained) * 10000,
            ) / 100
          : 0,
    }))
    .sort((a, b) => {
      if (b.winPct !== a.winPct) return b.winPct - a.winPct;
      if (b.timesObtained !== a.timesObtained) {
        return b.timesObtained - a.timesObtained;
      }
      return a.cardName.localeCompare(b.cardName);
    });

  return {
    cards: cardList,
    skipped,
  };
}

function analyzeRuns(parsedRuns) {
  return {
    summary: {
      totalFilesFound: parsedRuns.length,
    },
    winsAndLosses: countWinsAndLosses(parsedRuns),
    runsByCharacter: countRunsByCharacter(parsedRuns),
    relicStats: countRelicStats(parsedRuns),
    cardStats: countCardStats(parsedRuns),
  };
}

module.exports = { analyzeRuns };
