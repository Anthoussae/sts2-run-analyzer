const fs = require("fs/promises");

async function main() {
  const res = await fetch("https://spire-codex.com/api/relics");
  const data = await res.json();

  console.log("Total relics:", data.length);

  for (let i = 0; i < Math.min(5, data.length); i++) {
    console.log(data[i].name, "-", data[i].rarity);
  }

  await fs.writeFile("relics.json", JSON.stringify(data, null, 2));
}

main();
