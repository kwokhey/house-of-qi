/**
 * Bead colour families for "Shop by colour".
 * Each piece gets a colour automatically from its stone (or from its details,
 * e.g. "Mica · Purple"), unless one is chosen for it on the Stock page.
 */
export const COLOURS = [
  ["purple", "Purple", "#9478B8"],
  ["blue", "Blue", "#7FA9CB"],
  ["green", "Green", "#7FA37A"],
  ["pink", "Pink", "#E2A6B4"],
  ["red", "Red & Orange", "#C66A48"],
  ["gold", "Yellow & Gold", "#D9AE55"],
  ["brown", "Brown", "#9A6D48"],
  ["black", "Black & Grey", "#4D4945"],
  ["white", "White & Clear", "#EEE9E2"],
  ["multi", "Multi-colour", "conic-gradient(#C66A48,#D9AE55,#7FA37A,#7FA9CB,#9478B8,#E2A6B4,#C66A48)"],
];
const KEYS = new Set(COLOURS.map((c) => c[0]));
export const isColour = (k) => KEYS.has(k);

// colour words in the details win (e.g. "Golden", "Purple", "Deep green")
const WORDS = [
  [/purple|violet|lavender|lilac/i, "purple"], [/blue|aqua|teal/i, "blue"], [/green/i, "green"], [/pink|rose\b/i, "pink"],
  [/\bred\b|orange|cherry/i, "red"], [/gold|golden|yellow|honey|champagne/i, "gold"], [/brown|coffee|chocolate/i, "brown"],
  [/black|grey|gray|smoky/i, "black"], [/white|clear|snow|\bice\b/i, "white"],
];
const STONES = {
  purple: ["amethyst", "lavender amethyst", "auralite", "lepidolite", "charoite", "phosphosiderite", "kunzite", "ametrine", "sugilite", "super seven"],
  blue: ["larimar", "blue opal", "boulder opal", "blue lace agate", "blue apatite", "angelite", "blue onyx", "lapis lazuli", "chrysocolla", "aquamarine", "blue topaz", "kyanite", "sodalite", "amazonite"],
  green: ["green garnet", "diopside", "emerald", "variscite", "seraphinite", "jade", "moss agate", "green aventurine", "serpentine", "malachite", "peridot", "unakite", "prehnite", "green phantom", "moldavite", "chrysoprase", "epidote"],
  pink: ["mixed crystal", "rose quartz", "strawberry quartz", "rhodochrosite", "rhodonite", "morganite", "thulite", "pink opal", "pink calcite"],
  red: ["almandine", "hessonite", "garnet", "tanzania sunstone", "sunstone", "eudialyte", "carnelian", "red jasper", "south red agate", "ruby", "koi", "sun stone", "rainbow lattice"],
  gold: ["golden rutile", "golden healer", "yellow calcite", "amber", "baltic amber", "mica", "golden labradorite", "citrine", "libyan glass", "pyrite", "rabbit hair", "rutilated quartz", "azeztulite", "yellow koi"],
  brown: ["tiger eye", "tigers eye", "smoky quartz", "bronzite", "petrified wood", "copper rutilated quartz"],
  black: ["black tourmaline", "tektite", "labradorite", "obsidian", "onyx", "black onyx", "hematite", "nuummite", "eclipsite"],
  white: ["clear quartz", "selenite", "moonstone", "howlite", "tridacna", "tourmalinated quartz", "white jade", "pearl", "white phantom", "thousands layer phantom", "half-bowl phantom"],
  multi: ["fluorite", "multi-colour rutilated quartz", "tourmaline", "rainbow tourmaline", "ocean jasper", "mookaite jasper", "petersite", "picture jasper", "4 seasons phantom", "multicolour phantom", "four seasons phantom", "ammolite"],
};
const BY_STONE = {};
for (const [k, list] of Object.entries(STONES)) for (const s of list) BY_STONE[s] = k;

/**
 * Automatic colour for a stock row { stone, variant }.
 * 1. A colour word in the details ("Deep purple", "Size 11, pink") — but not metal ("18k gold", "silver"),
 *    string colour ("pink string") or accents after "with" ("with aquamarine beads").
 * 2. Names that say multicolour / candy / four seasons → Multi-colour.
 * 3. The FIRST stone in the name decides ("Rose Quartz & Red-Brown Mica" → pink): a colour word at its start
 *    ("Red Garnet", "Yellow Koi"), else the stone list, else a stone named in brackets ("Sea Bracelet (Larimar)").
 */
const clean = (t) => String(t || "").toLowerCase().replace(/['’]/g, "");
const findStone = (t) => {
  if (!t) return "";
  if (BY_STONE[t]) return BY_STONE[t];
  const hit = Object.keys(BY_STONE).sort((a, b) => b.length - a.length).find((k) => t.includes(k));
  return hit ? BY_STONE[hit] : "";
};
const wordColour = (t, skipSmoky) => { for (const [re, k] of WORDS) { if (skipSmoky && k === "black" && !/black|grey|gray/.test(t)) continue; if (re.test(t)) return k; } return ""; };

export function autoColour(r) {
  const det = clean(r.variant)
    .replace(/(\bwith\b|\bw\/).*$/, " ")                                   // accents: "with aquamarine beads"
    .replace(/\b\w+\s+(string|cord|thread|rope)\b/g, " ")                  // "pink string"
    .replace(/\b(\d+k\s*)?(white |rose |yellow )?(gold|silver|platinum)\b|\bdiamonds?\b/g, " "); // metal
  const fromDet = wordColour(det);
  if (fromDet) return fromDet;
  const name = clean(r.stone).replace(/black currant/g, "currant");
  if (/multi-?colou?r(ed)?\b|candy|four seasons|mixed colou?r/.test(name + " " + clean(r.variant))) return "multi";
  const paren = (name.match(/\(([^)]*)\)/) || [])[1] || "";
  const bare = name.replace(/\s*\(.*?\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const first = bare.split(/\s*(?:&|,|\+)\s*/)[0] || bare;
  return wordColour(first.split(" ").slice(0, 2).join(" "), true)
    || findStone(first) || findStone(paren.trim()) || findStone(bare)
    || wordColour(bare, true) || "multi";
}
export const colourOf = (r) => (isColour(r.colour) ? r.colour : autoColour(r));
