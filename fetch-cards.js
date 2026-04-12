const fs = require("fs/promises");

async function main() {
  const res = await fetch("https://spire-codex.com/api/cards");
  const data = await res.json();

  console.log("Total cards:", data.length);

  // Just print first 5 names as a sanity check
  for (let i = 0; i < 5; i++) {
    console.log(data[i].name, "-", data[i].color);
  }

  // Save raw JSON
  await fs.writeFile("cards.json", JSON.stringify(data, null, 2));
}

main();
