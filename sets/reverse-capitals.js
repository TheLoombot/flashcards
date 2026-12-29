import world from "./world-capitals.js";
import { aliases } from "./country-aliases.js";

// Capital -> country. Countries with several capitals ("Sucre (constitutional); La Paz (...)") get one card per city.
// Jerusalem stays with Israel, so Palestine only gets Ramallah.
const cities = (country, text) => {
  if (country === "Palestine") return ["Ramallah"];
  return text.split(/[;,](?![^(]*\))/).map((s) => s.replace(/\(.*?\)/g, "").trim()).filter(Boolean);
};

const cards = [];
for (const c of world.cards) {
  const list = c.back.includes("D.C.") ? ["Washington, D.C."] : cities(c.front, c.back);
  for (const city of list) cards.push({ front: city, back: c.front, accept: aliases[c.front], mnemonic: list.length === 1 ? c.mnemonic : undefined });
}

export default {
  id: "reverse-capitals",
  frontLabel: "Capital", backLabel: "Country",
  title: "World Capitals (Reverse)",
  description: "Name the country from its capital city.",
  cards,
};
