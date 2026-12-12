const { fetchMerged } = require("./fetch-codex");

fetchMerged("cards", "cards.json", "color").catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
