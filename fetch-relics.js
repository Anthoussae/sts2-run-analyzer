const { fetchMerged } = require("./fetch-codex");

fetchMerged("relics", "relics.json", "pool").catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
