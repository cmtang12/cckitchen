// The voice helper's brain. It answers questions about one recipe, on the phone,
// with no AI service: amounts ("how many tablespoons of salt?"), oven temperature,
// how long things take, the steps, and quick swaps that fit the type of food.

import type { CuisineType, Ingredient, Recipe } from "../types";
import { SWAP_NAMES, type FoodStyle, type Swap } from "./kitchenSwaps";

export type HelperAction =
  | { type: "goToStep"; step: number }
  | { type: "timer"; minutes: number }
  | { type: "stop" };

export interface HelperAnswer {
  text: string;
  action?: HelperAction;
}

export interface HelperContext {
  /** The step on screen (0-based), when cooking. */
  step: number;
  /** Cooking Mode can start a timer; the recipe page can't. */
  canStartTimer: boolean;
}

// ---------------------------------------------------------------------------
// Words

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, sixty: 60,
};
const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
};

function clean(text: string) {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9'\/½¼¾⅓⅔⅛.\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stem(word: string) {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && /(oes|ches|shes)$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word match that also accepts a plural: "egg" matches "eggs". */
function hasPhrase(text: string, phrase: string) {
  return new RegExp(`\\b${escapeRe(phrase)}(?:s|es)?\\b`).test(text);
}

// Words that don't name an ingredient, so "how much salt did I need" is about salt.
const NOT_FOOD = new Set(
  (
    "how much many what which the did do does need needed i of is it a an to for in on at be use used using should " +
    "put add added recipe again was were are my this that there any some call calls say says said tell me you can " +
    "could would will we our it's its supposed amount quantity much tablespoon teaspoon cup gram ounce pound ml " +
    "milliliter liter tbsp tsp oz lb g kg and or with if go goes get have has had about like just still too also " +
    "okay ok um uh so then now hey please again total whole all fresh chopped minced diced sliced large small medium " +
    "big little finely roughly cut into plus more less extra double half triple twice dish food make making"
  ).split(" "),
);

// Descriptions to drop from an ingredient's name before matching it.
const DESCRIPTORS =
  /\b(fresh|freshly|chopped|minced|diced|sliced|thinly|finely|roughly|coarsely|large|small|medium|optional|divided|to taste|for serving|for garnish|packed|softened|melted|room temperature|cold|warm|peeled|grated|shredded|crushed|ground black)\b/g;

function ingredientWords(name: string) {
  return clean(name.replace(/\(.*?\)/g, " "))
    .replace(DESCRIPTORS, " ")
    .split(/[\s,/-]+/)
    .filter(isFoodWord)
    .map(stem);
}

function isFoodWord(w: string) {
  return w.length > 1 && !/^\d/.test(w) && !NOT_FOOD.has(w) && !NOT_FOOD.has(stem(w));
}

/** Splits a step into sentences, keeping "1.5" together. */
function sentences(step: string) {
  return step.match(/(?:[^.!?;]|\.(?=\d))+[.!?;]?/g) ?? [step];
}

function questionWords(q: string) {
  return q.split(/[\s,/-]+/).filter(isFoodWord).map(stem);
}

/** The recipe ingredient a question is about, if any. */
export function findIngredient(recipe: Recipe, question: string): Ingredient | undefined {
  const q = clean(question);
  const words = questionWords(q);
  if (words.length === 0) return undefined;
  let best: { ing: Ingredient; score: number } | undefined;
  for (const ing of recipe.ingredients) {
    const name = ingredientWords(ing.name);
    if (name.length === 0) continue;
    const hits = name.filter((w) => words.includes(w)).length;
    if (hits === 0) continue;
    // Matching every word of a short name beats one word of a long one.
    const score = hits * 10 + (hits === name.length ? 5 : 0) - name.length;
    if (!best || score > best.score) best = { ing, score };
  }
  return best?.ing;
}

// ---------------------------------------------------------------------------
// Amounts and units

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

type Unit = "tsp" | "tbsp" | "cup" | "ml";
const IN_TSP: Record<Unit, number> = { tsp: 1, tbsp: 3, cup: 48, ml: 0.2029 };
const UNIT_NAMES: Record<Unit, [string, string]> = {
  tsp: ["teaspoon", "teaspoons"],
  tbsp: ["tablespoon", "tablespoons"],
  cup: ["cup", "cups"],
  ml: ["ml", "ml"],
};

function readUnit(word: string): Unit | undefined {
  if (/^(tsp|tsps|teaspoons?|t)$/.test(word)) return "tsp";
  if (/^(tbsp|tbsps|tbs|tbl|tablespoons?|T)$/.test(word)) return "tbsp";
  if (/^(cups?|c)$/i.test(word)) return "cup";
  if (/^(ml|milliliters?|millilitres?)$/i.test(word)) return "ml";
  return undefined;
}

/** "1 1/2 tbsp" -> { qty: 1.5, unit: "tbsp" }. Ranges use the first number. */
function readAmount(text: string): { qty: number; unit?: Unit; rest: string } | undefined {
  let t = text.trim();
  let qty: number;
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^(\d+)\s+(\d+)\/(\d+)/))) qty = Number(m[1]) + Number(m[2]) / Number(m[3]);
  else if ((m = t.match(/^(\d+)\/(\d+)/))) qty = Number(m[1]) / Number(m[2]);
  else if ((m = t.match(/^(\d+(?:\.\d+)?)?\s*([½¼¾⅓⅔⅛])?/)) && (m[1] || m[2])) qty = Number(m[1] || 0) + (m[2] ? FRACTIONS[m[2]] : 0);
  else return undefined;
  t = t.slice(m[0].length).replace(/^\s*(?:-|–|to)\s*[\d½¼¾⅓⅔⅛./ ]+/, "").trim();
  const word = t.match(/^([A-Za-z]+)\.?\s*/);
  const unit = word ? (word[1] === "T" ? "tbsp" : readUnit(word[1].toLowerCase())) : undefined;
  return { qty, unit, rest: unit && word ? t.slice(word[0].length).trim() : t };
}

/** 1.5 -> "1 ½", 0.333 -> "⅓". Rounds to kitchen-friendly fractions. */
function prettyQty(n: number) {
  const whole = Math.floor(n + 0.02);
  const part = n - whole;
  const options: [number, string][] = [[0, ""], [0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"], [1, ""]];
  let best = options[0];
  for (const o of options) if (Math.abs(part - o[0]) < Math.abs(part - best[0])) best = o;
  const w = best[0] === 1 ? whole + 1 : whole;
  if (w === 0 && best[1]) return best[1];
  return best[1] ? `${w} ${best[1]}` : `${w}`;
}

function unitLabel(unit: Unit, qty: number) {
  return UNIT_NAMES[unit][qty > 1.01 ? 1 : 0];
}

const pick = <T,>(options: T[]) => options[Math.floor(Math.random() * options.length)];

/** "a, b and c" */
function joinNatural(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const COUNT_UNITS = /^(lbs?|pounds?|oz|ounces?|g|grams?|kg|cans?|packages?|pkgs?|pinch(es)?|dash(es)?|cloves?|bunch(es)?|heads?|slices?|sticks?|sprigs?|stalks?|jars?|bottles?|handfuls?|quarts?|pints?|liters?|litres?)$/i;

/** "1 1/2 tsp" + "kosher salt" -> "1 ½ teaspoons of kosher salt" */
function niceAmount(ing: Ingredient) {
  const amount = ing.amount?.trim();
  const parsed = amount ? readAmount(amount) : undefined;
  if (!parsed) return amountText(ing);
  const name = ing.name.replace(/\s+/g, " ").trim();
  if (parsed.unit) return `${prettyQty(parsed.qty)} ${unitLabel(parsed.unit, parsed.qty)} of ${name}`;
  const rest = parsed.rest.trim();
  if (!rest) return `${prettyQty(parsed.qty)} ${name}`;
  return COUNT_UNITS.test(rest) ? `${prettyQty(parsed.qty)} ${rest} of ${name}` : `${prettyQty(parsed.qty)} ${rest} ${name}`;
}

function amountText(ing: Ingredient) {
  const amount = ing.amount?.trim();
  if (!amount) return ing.name;
  // Some recipes put the size in the amount ("2 cloves"), some only a number.
  return `${amount} ${ing.name}`.replace(/\s+/g, " ");
}

/** "fresh basil, chopped" -> "basil" */
function displayName(ing: Ingredient) {
  // Some recipes put the amount in the name: "1/3 cup brown sugar".
  const name = readAmount(ing.name)?.rest || ing.name;
  return clean(name.replace(/\(.*?\)/g, " ").replace(/,.*$/, "")).replace(DESCRIPTORS, " ").replace(/\s+/g, " ").trim() || ing.name;
}

function askedUnit(q: string): Unit | undefined {
  if (/\b(teaspoons?|tsp)\b/.test(q)) return "tsp";
  if (/\b(tablespoons?|tbsp)\b/.test(q)) return "tbsp";
  if (/\bcups?\b/.test(q)) return "cup";
  if (/\b(ml|milliliters?|millilitres?)\b/.test(q)) return "ml";
  return undefined;
}

function scaleFactor(q: string) {
  if (/\b(double|twice|two batches|2 batches)\b/.test(q)) return 2;
  if (/\b(triple|three batches)\b/.test(q)) return 3;
  if (/\b(half|halve|halving)\b/.test(q)) return 0.5;
  return 1;
}

/** The first step that uses this ingredient, for "it goes in at step 3". */
function stepUsing(recipe: Recipe, ing: Ingredient) {
  const words = ingredientWords(ing.name).reverse();
  for (const key of words) {
    const i = recipe.instructions.findIndex((s) => questionWords(clean(s)).includes(key));
    if (i >= 0) return i;
  }
  return -1;
}

function answerAmount(recipe: Recipe, ing: Ingredient, q: string): string {
  const factor = scaleFactor(q);
  const want = askedUnit(q);
  const fromAmount = readAmount(ing.amount || "");
  const parsed = fromAmount ?? readAmount(ing.name);
  const step = stepUsing(recipe, ing);
  const where = step >= 0 ? ` It goes in at step ${step + 1}.` : "";

  if (!ing.amount?.trim() && !parsed) return `The recipe doesn't give an amount for ${displayName(ing)}, so add it to taste.${where}`;
  if (!parsed) return `You'll need ${amountText(ing)}.${where}`;

  const qty = parsed.qty * factor;
  const unitPart = parsed.unit ? unitLabel(parsed.unit, qty) : "";
  const tail = fromAmount ? `${unitPart || parsed.rest} ${ing.name}` : `${unitPart} ${parsed.rest}`;
  const scaledText = factor === 1 ? amountText(ing) : `${prettyQty(qty)} ${tail}`.replace(/\s+/g, " ").trim();
  const lead = factor === 1 ? `You'll need ${niceAmount(ing)}.` : `${factor === 2 ? "Doubled" : factor === 3 ? "Tripled" : "Halved"}, that's ${scaledText}.`;

  if (want && parsed.unit && want !== parsed.unit) {
    const converted = (qty * IN_TSP[parsed.unit]) / IN_TSP[want];
    if (want === "ml") return `${lead} That's about ${Math.round(converted / 5) * 5} ml.${where}`;
    return `${lead} In ${UNIT_NAMES[want][1]}, that's ${prettyQty(converted)}.${where}`;
  }
  return `${lead}${where}`;
}

// ---------------------------------------------------------------------------
// Type of food, for swaps

const STYLE_OF_CUISINE: Record<CuisineType, FoodStyle> = {
  asian: "asian", chinese: "asian", japanese: "asian", korean: "asian", thai: "asian", vietnamese: "asian",
  hispanic: "latin", mexican: "latin", spanish: "mediterranean",
  italian: "italian", mediterranean: "mediterranean", greek: "mediterranean", "middle-eastern": "mediterranean", french: "mediterranean",
  indian: "indian", american: "american",
};

const STYLE_HINTS: [FoodStyle, RegExp][] = [
  ["asian", /\b(soy sauce|tamari|fish sauce|sesame oil|rice vinegar|mirin|gochujang|miso|oyster sauce|hoisin|sriracha|lemongrass|bok choy|nori|kimchi|sake|shaoxing|udon|ramen|teriyaki|stir[- ]?fry|pad thai|pho|bulgogi|fried rice)\b/],
  ["latin", /\b(tortillas?|salsa|jalape[nñ]o|chipotle|cotija|queso|enchilada|taco|burrito|black beans|adobo|carnitas|pico de gallo)\b/],
  ["indian", /\b(garam masala|turmeric|curry|ghee|paneer|cardamom|tikka|masala|dal|naan|basmati)\b/],
  ["italian", /\b(parmesan|parmigiano|mozzarella|pasta|spaghetti|penne|marinara|pesto|risotto|lasagna|prosciutto|ricotta)\b/],
  ["mediterranean", /\b(feta|tahini|chickpeas?|za'?atar|sumac|hummus|tzatziki|kalamata|pita|couscous|harissa)\b/],
];

function cuisineLabel(recipe: Recipe, style: FoodStyle) {
  const specific = recipe.cuisineTypes?.find((c) => STYLE_OF_CUISINE[c] === style);
  if (specific && specific !== "asian") return specific.charAt(0).toUpperCase() + specific.slice(1).replace("-", " ");
  return { asian: "Asian", latin: "Latin", italian: "Italian", mediterranean: "Mediterranean", indian: "Indian", american: "American", baking: "" }[style];
}

/** The types of food this recipe is, best guess first. */
export function foodStyles(recipe: Recipe): FoodStyle[] {
  const styles: FoodStyle[] = [];
  const all = clean(`${recipe.name} ${recipe.ingredients.map((i) => i.name).join(" ")} ${recipe.instructions.join(" ")}`);
  const ingredients = clean(recipe.ingredients.map((i) => i.name).join(" "));
  const baking =
    /\b(bake|baking|oven)\b/.test(all) &&
    /\bflour\b/.test(ingredients) &&
    /\b(sugar|baking powder|baking soda|yeast)\b/.test(ingredients);
  if (baking) styles.push("baking");
  for (const c of recipe.cuisineTypes || []) {
    const s = STYLE_OF_CUISINE[c];
    if (s && !styles.includes(s)) styles.push(s);
  }
  for (const [style, re] of STYLE_HINTS) if (re.test(all) && !styles.includes(style)) styles.push(style);
  return styles;
}

function findSwap(text: string): { name: string; swap: Swap } | undefined {
  return SWAP_NAMES.find(({ name }) => hasPhrase(text, name));
}

function answerSwap(recipe: Recipe, q: string): string {
  const target = swapTarget(q);
  // "Can I use honey instead of sugar?" is about sugar.
  let found = (target && findSwap(target)) || findSwap(q);
  const ing = (target && findIngredient(recipe, target)) || findIngredient(recipe, q);

  // "No vinegar" when the recipe has rice vinegar: answer for rice vinegar.
  if (ing) {
    const fromRecipe = findSwap(clean(ing.name));
    if (fromRecipe && (!found || (fromRecipe.name.length > found.name.length && hasPhrase(clean(ing.name), found.name)))) {
      found = fromRecipe;
    }
  }

  const item = found?.name ?? (ing ? ingredientWords(ing.name).join(" ") : target);
  const usesIt = ing?.amount?.trim() ? ` The recipe calls for ${niceAmount(ing)}.` : "";

  if (!found) {
    if (!item) return "Sure, which ingredient do you need a swap for?";
    return `Hmm, I don't have a good swap for ${item}. If it's only a little, like a garnish or a pinch, you can usually leave it out.${usesIt}`;
  }

  const styles = foodStyles(recipe);
  const style = styles.find((s) => found!.swap.for?.[s]);
  const advice = style ? found.swap.for![style]! : found.swap.general;
  const why = !style ? "" : style === "baking" ? "Since you're baking, here's what works best. " : `Since this is ${/^[AEIOU]/.test(cuisineLabel(recipe, style)) ? "an" : "a"} ${cuisineLabel(recipe, style)} dish, here's what works best. `;
  return `${pick(["No problem.", "That's okay.", "Easy fix."])} ${why}${advice}${usesIt}`;
}

/** The thing after "instead of" / "don't have", for when nothing matched. */
function swapTarget(q: string) {
  const m = q.match(/(?:instead of|substitute for|sub for|replace|swap out|swap|in place of|out of|don't have|dont have|do not have|no more|without|replacement for|alternative to|alternative for)\s+(?:any |some |the |a |an |my )?(.+)/);
  if (!m) return "";
  return m[1].replace(/\b(what|which|can|could|should|is|then|so|anymore|right now|at home|on hand|in the house|for this|in this|here)\b.*$/, "").trim();
}

// ---------------------------------------------------------------------------
// Temperature

interface TempFound { degrees: number; unit: "F" | "C" | ""; step: number; internal: boolean; airFryer: boolean }

function findTemps(recipe: Recipe): TempFound[] {
  const found: TempFound[] = [];
  recipe.instructions.forEach((step, i) => {
    for (const sentence of sentences(step)) {
      const s = sentence.toLowerCase();
      const re = /(\d{3})\s*(?:°|º|degrees?|deg\.?)?\s*(f|c|fahrenheit|celsius)?\b/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(s))) {
        const degrees = Number(m[1]);
        const marked = /°|º|deg/.test(m[0]) || !!m[2];
        const ovenWords = /\b(oven|preheat|bake|roast|broil|air fr|heat to|temperature)\b/.test(s);
        if (!marked && !ovenWords) continue;
        if (degrees < 90 || degrees > 600) continue;
        const unit = m[2] ? (m[2].startsWith("c") ? "C" : "F") : degrees > 260 ? "F" : "";
        found.push({
          degrees,
          unit,
          step: i,
          internal: /\b(internal|thermometer|registers|reads|inserted)\b/.test(s),
          airFryer: /air[- ]?fr/.test(s),
        });
      }
    }
  });
  return found;
}

const fmtTemp = (t: TempFound) => `${t.degrees}°${t.unit}`;

const SAFE_TEMPS: [RegExp, string][] = [
  [/\b(chicken|turkey|duck|poultry)\b/, "Chicken and turkey are done at 165°F (74°C) in the thickest part."],
  [/\bground\b/, "Ground meat is done at 160°F (71°C)."],
  [/\b(pork|ham)\b/, "Pork is done at 145°F (63°C), then let it rest 3 minutes."],
  [/\b(fish|salmon|cod|tuna|shrimp|seafood)\b/, "Fish is done at 145°F (63°C), or when it flakes easily."],
  [/\b(beef|steak|lamb)\b/, "Steak: 130°F for medium-rare, 140°F for medium, 145°F to be fully safe."],
];

function answerTemperature(recipe: Recipe, q: string): string {
  const temps = findTemps(recipe);
  const wantsInternal = /\b(internal|inside|done|safe|thermometer|meat)\b/.test(q);

  if (wantsInternal) {
    const internal = temps.filter((t) => t.internal);
    if (internal.length) return `It's done at ${fmtTemp(internal[0])} inside (step ${internal[0].step + 1}).`;
    const text = clean(`${q} ${recipe.name} ${recipe.ingredients.map((i) => i.name).join(" ")}`);
    const safe = SAFE_TEMPS.find(([re]) => re.test(text));
    if (safe) return `The recipe doesn't say, but as a guide: ${safe[1]}`;
    return "The recipe doesn't give an inside temperature.";
  }

  const wantsAirFryer = /air[- ]?fr/.test(q);
  const cooking = temps.filter((t) => !t.internal && (!wantsAirFryer || t.airFryer));
  if (cooking.length === 0) {
    if (recipe.cookingMethod?.length && !recipe.cookingMethod.some((m) => m === "oven" || m === "air fryer")) {
      const m = recipe.cookingMethod[0];
      const how = m === "no cook" ? "without cooking" : `${m === "stovetop" || m === "grill" ? "on the" : "in the"} ${m}`;
      return `This one is made ${how}, so there's no oven temperature.`;
    }
    return "The recipe doesn't list a temperature.";
  }
  const first = cooking[0];
  const appliance = first.airFryer ? "air fryer" : "oven";
  const verb = /preheat/i.test(recipe.instructions[first.step]) ? `Preheat the ${appliance} to` : `Set the ${appliance} to`;
  let text = `${verb} ${fmtTemp(first)} (step ${first.step + 1}).`;
  const later = cooking.find((t) => t.degrees !== first.degrees);
  if (later) text += ` Later it changes to ${fmtTemp(later)} at step ${later.step + 1}.`;
  return text;
}

// ---------------------------------------------------------------------------
// Time

const TIME_PHRASE = /(\d+(?:\.\d+)?(?:\s*(?:-|–|to)\s*\d+)?)\s*(minutes?|mins?|hours?|hrs?|seconds?|secs?)\b/i;
const TIME_VERBS = ["bake", "roast", "simmer", "boil", "cook", "rest", "marinate", "rise", "proof", "chill", "fry", "sear", "steam", "microwave", "broil", "grill", "soak", "cool", "saute", "sauté", "brown", "reduce", "air fry", "pressure cook"];

function sentenceWithTime(step: string, verb?: string) {
  const parts = sentences(step);
  return parts.find((s) => TIME_PHRASE.test(s) && (!verb || s.toLowerCase().includes(verb))) ??
    (verb ? undefined : parts.find((s) => TIME_PHRASE.test(s)));
}

function answerTime(recipe: Recipe, q: string, ctx: HelperContext): string {
  const verb = TIME_VERBS.find((v) => q.includes(v) || q.includes(v + "s") || q.includes(v.replace(/e$/, "") + "ing"));
  const total = /\b(total|whole|all|altogether|start to finish|whole recipe|whole thing)\b/.test(q);

  if (!total) {
    // Look at the current step first, then the rest in order.
    const order = [ctx.step, ...recipe.instructions.map((_, i) => i).filter((i) => i !== ctx.step)];
    for (const i of order) {
      const step = recipe.instructions[i];
      if (!step) continue;
      if (verb && !step.toLowerCase().includes(verb.replace(/e$/, ""))) continue;
      if (!verb && i !== ctx.step) continue;
      const sentence = sentenceWithTime(step, verb?.replace(/e$/, ""));
      if (sentence) return `Step ${i + 1}: ${sentence.trim()}`;
    }
  }
  const missed = verb && !total ? `I couldn't find how long to ${verb}. ` : "";
  if (recipe.cookingTime) {
    const t = recipe.cookingTime;
    const nice = t >= 60 ? `${Math.floor(t / 60)} hour${t >= 120 ? "s" : ""}${t % 60 ? ` ${t % 60} minutes` : ""}` : `${t} minutes`;
    return `${missed}The whole recipe takes about ${nice}.`;
  }
  return `${missed || "The recipe doesn't say how long."}`.trim();
}

// ---------------------------------------------------------------------------
// Steps and timer

function readStep(recipe: Recipe, i: number, ctx?: HelperContext) {
  const last = i === recipe.instructions.length - 1 && i > 0;
  let text = `${last ? "Last step! " : ""}Step ${i + 1}. ${recipe.instructions[i]}`;
  const sentence = sentenceWithTime(recipe.instructions[i]);
  const m = sentence?.match(TIME_PHRASE);
  if (ctx?.canStartTimer && m && !/hour|hr/i.test(m[2])) {
    const n = Number(m[1].split(/\s*(?:-|–|to)\s*/).pop());
    if (n > 0) text += `\nWant a ${n} minute timer? Just say "start the timer."`;
  }
  return text;
}

const GROUPS: [string, string][] = [
  ["produce", "Produce"],
  ["meat", "Meat and fish"],
  ["dairy", "From the fridge"],
  ["frozen", "From the freezer"],
  ["bakery", "Bread"],
  ["pantry", "From the pantry"],
  ["spices", "From the spice rack"],
  ["beverages", "Drinks"],
  ["other", "Also"],
];

/** What to set out before cooking: names only, grouped by where they live. */
function gatherList(recipe: Recipe): string {
  const seen = new Set<string>();
  const items = recipe.ingredients
    .map((ing) => ({ ing, name: displayName(ing) }))
    .filter(({ name }) => name && !seen.has(name) && seen.add(name));
  if (items.length === 0) return "This recipe doesn't have any ingredients listed.";

  const lines = [`Let's get everything out! You'll need ${items.length} ${items.length === 1 ? "thing" : "things"}.`];
  const groups = GROUPS.map(([cat, label]) => ({ label, names: items.filter(({ ing }) => (ing.category || "other") === cat).map((i) => i.name) }))
    .filter((g) => g.names.length);
  const known = items.filter(({ ing }) => GROUPS.some(([cat]) => cat === (ing.category || "other"))).length;
  if (groups.length <= 1 || known < items.length) {
    lines.push(`${joinNatural(items.map((i) => i.name))}.`);
  } else {
    for (const g of groups) lines.push(`${g.label}: ${joinNatural(g.names)}.`);
  }
  lines.push(`That's everything. Say "read the steps" when you're ready to cook.`);
  return lines.join("\n");
}

function parseNumber(text: string): number | undefined {
  const digits = text.match(/\b(\d+(?:\.\d+)?)\b/);
  if (digits) return Number(digits[1]);
  for (const [word, n] of Object.entries(NUMBER_WORDS).sort((a, b) => b[0].length - a[0].length)) {
    if (new RegExp(`\\b${word}\\b`).test(text)) return n;
  }
  return undefined;
}

function answerTimer(q: string, ctx: HelperContext, recipe: Recipe): HelperAnswer {
  if (!ctx.canStartTimer) return { text: "I can set timers in Cooking Mode. Tap Start Cooking Mode, then ask me again." };
  let minutes: number | undefined;
  if (/half an hour|half hour/.test(q)) minutes = 30;
  else if (/\b(hour|hours)\b/.test(q)) minutes = (parseNumber(q.replace(/\ban hour\b/, "1 hour")) ?? 1) * 60;
  else if (/\b(minute|minutes|min|mins)\b/.test(q)) minutes = parseNumber(q);
  if (!minutes) {
    const sentence = recipe.instructions[ctx.step] && sentenceWithTime(recipe.instructions[ctx.step]);
    const m = sentence?.match(TIME_PHRASE);
    if (m) {
      const n = Number(m[1].split(/\s*(?:-|–|to)\s*/).pop());
      minutes = /hour|hr/i.test(m[2]) ? n * 60 : n;
    }
  }
  if (!minutes) return { text: "Sure, for how many minutes?" };
  return { text: `Okay, ${minutes} minute timer started. I'll chime when it's done.`, action: { type: "timer", minutes } };
}

// ---------------------------------------------------------------------------
// The answer

export function answerQuestion(recipe: Recipe, raw: string, ctx: HelperContext): HelperAnswer {
  const q = clean(raw);
  const steps = recipe.instructions.length;
  if (!q) return { text: "Sorry, I didn't catch that. Could you say it again?" };

  // Stopping and thanks
  if (/^(stop|stop listening|that's all|that's it|i'm done|im done|done|bye|goodbye|never mind|nevermind|cancel)$/.test(q) || /\bstop listening\b/.test(q)) {
    return { text: "Okay, I'll be quiet. Tap the mic whenever you need me.", action: { type: "stop" } };
  }
  if (/^(thanks|thank you|thank you so much|thanks so much|perfect|great|awesome|got it|ok|okay|cool|nice)$/.test(q)) {
    return { text: pick(["You're welcome!", "Happy to help!", "Anytime!"]) };
  }
  if (/^(hi|hello|hey|hey there|good morning|good evening)$/.test(q)) {
    return { text: "Hi! I can help you gather ingredients, read the steps, or answer a question." };
  }

  // Mise en place: what to set out, names only
  if (
    /\b(gather|mise en place|meez|get (everything )?out|pull out|set out|lay out|take out|what do i need|what ingredients|which ingredients|list (the |of )?ingredients|(read|tell) me (the )?ingredients|read (the )?ingredients|ingredient list|what goes in)\b/.test(q) &&
    !/\b(amount|amounts|how much|measure)\b/.test(q)
  ) {
    return { text: gatherList(recipe) };
  }

  // Read the steps from the top
  if (steps > 0 && /\b(read (me )?(the |all the )?steps|walk me through|let'?s (start|cook|begin)|start cooking|from the (top|beginning|start)|start over|how do i make)\b/.test(q)) {
    return {
      text: `Okay, let's cook! There ${steps === 1 ? "is 1 step" : `are ${steps} steps`}.\n${readStep(recipe, 0, ctx)}\nSay "next" when you're ready, or ask me anything.`,
      action: { type: "goToStep", step: 0 },
    };
  }

  // Timer
  if (/\b(timer|remind me|set an alarm)\b/.test(q)) return answerTimer(q, ctx, recipe);

  // Steps
  if (steps > 0) {
    if (/\b(next step|what'?s next|do next|go next|go forward|then what|what now|what do i do now)\b|^(next|okay next|ok next|next one)$/.test(q)) {
      if (ctx.step >= steps - 1) return { text: "That was the last step. You did it! Enjoy." };
      return { text: readStep(recipe, ctx.step + 1, ctx), action: { type: "goToStep", step: ctx.step + 1 } };
    }
    if (/\b(previous step|last step i did|go back|step back|back a step)\b|^(back|previous)$/.test(q)) {
      const s = Math.max(0, ctx.step - 1);
      return { text: readStep(recipe, s, ctx), action: { type: "goToStep", step: s } };
    }
    if (/\b(repeat|say that again|say it again|read (it|that|this) again|what was that|current step|what step|which step|where am i|read (the|this) step)\b/.test(q)) {
      return { text: readStep(recipe, Math.min(ctx.step, steps - 1), ctx) };
    }
    const numbered = q.match(/\bstep (\d+|[a-z]+)\b/);
    const ordinal = q.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final) step\b/);
    if (numbered || ordinal) {
      let n: number | undefined;
      if (numbered) n = /^\d+$/.test(numbered[1]) ? Number(numbered[1]) : NUMBER_WORDS[numbered[1]];
      if (ordinal) n = /last|final/.test(ordinal[1]) ? steps : ORDINALS[ordinal[1]];
      if (n && n >= 1 && n <= steps && !/\b(how long|how much|temperature)\b/.test(q)) {
        return { text: readStep(recipe, n - 1, ctx), action: { type: "goToStep", step: n - 1 } };
      }
      if (n && n > steps) return { text: `This recipe has ${steps} steps.` };
    }
  }

  // Swaps
  if (/^(no|i have no|we have no|we're out of|i'm out of)\b/.test(q) || /\b(instead|substitut\w*|sub for|replace\w*|swap\w*|in place of|alternative|out of|ran out|run out|don't have|dont have|do not have|didn't buy|forgot to buy|no more|without|other than|use for)\b/.test(q)) {
    return { text: answerSwap(recipe, q) };
  }

  // Time ("how long in the oven" is about time, not temperature)
  if (/\b(how long|how many minutes|how many hours|how much time|when is it done|when will it be done|cook time|cooking time|total time)\b/.test(q)) {
    return { text: answerTime(recipe, q, ctx) };
  }

  // Temperature
  if (/\b(temperature|temp|degrees|preheat|how hot|oven|heat setting)\b/.test(q)) {
    return { text: answerTemperature(recipe, q) };
  }

  // Servings
  if (/\b(servings?|serves|portions?|how many people|feed)\b/.test(q)) {
    return { text: `It makes ${recipe.servings} serving${recipe.servings === 1 ? "" : "s"}.` };
  }

  // The ingredient list
  // All the amounts at once
  if (/\bingredients\b/.test(q) && /\b(amount|amounts|how much|measure)\b/.test(q)) {
    if (recipe.ingredients.length === 0) return { text: "This recipe doesn't have ingredients listed." };
    return { text: ["Here's everything with amounts.", ...recipe.ingredients.map((i) => `${niceAmount(i)}.`)].join("\n") };
  }

  // Amounts: "how many tablespoons of salt?", "do I need eggs?"
  const ing = findIngredient(recipe, q);
  if (ing) return { text: answerAmount(recipe, ing, q) };

  if (/\b(do i need|is there|does it (have|need|use)|does this (have|need|use))\b/.test(q)) {
    const item = questionWords(q).join(" ");
    if (item) return { text: `Nope, there's no ${item} in this recipe.` };
  }

  // A swap question without the usual words: "basil?" when there's no basil
  const swap = findSwap(q);
  if (swap && /\b(what can i use|what else|can i use)\b/.test(q)) return { text: answerSwap(recipe, q) };

  return {
    text: `Hmm, I'm not sure about that one. You can ask me to gather the ingredients, read the steps, how much of something you need, the oven temperature, or what to use instead of an ingredient.`,
  };
}

// ---------------------------------------------------------------------------
// Speaking

const FRACTION_WORDS: Record<string, string> = { "½": "a half", "¼": "a quarter", "¾": "three quarters", "⅓": "a third", "⅔": "two thirds", "⅛": "an eighth" };

/** Makes an answer easy to say out loud: "1 ½ tbsp" -> "1 and a half tablespoons". */
export function forSpeech(text: string) {
  const SLASH: Record<string, string> = { "1/2": "½", "1/4": "¼", "3/4": "¾", "1/3": "⅓", "2/3": "⅔", "1/8": "⅛" };
  return text
    .replace(/\b([123])\/([2348])\b/g, (m) => SLASH[m] ?? m)
    .replace(/(\d+)\s*([½¼¾⅓⅔⅛])/g, (_, n, f) => `${n} and ${FRACTION_WORDS[f]}`)
    .replace(/([½¼¾⅓⅔⅛])/g, (f) => FRACTION_WORDS[f])
    .replace(/\b1\/2\b/g, "a half")
    .replace(/\b1\/4\b/g, "a quarter")
    .replace(/\b3\/4\b/g, "three quarters")
    .replace(/\b1\/3\b/g, "a third")
    .replace(/\b2\/3\b/g, "two thirds")
    .replace(/\b1\/8\b/g, "an eighth")
    .replace(/\btsps?\b\.?/gi, "teaspoons")
    .replace(/\btbsps?\b\.?/gi, "tablespoons")
    .replace(/\blbs?\b\.?/gi, "pounds")
    .replace(/\boz\b\.?/gi, "ounces")
    // "1 tablespoons" -> "1 tablespoon", "a half teaspoons" -> "half a teaspoon"
    // ("1 and a half teaspoons" stays as it is)
    .replace(/(\band )?\b(1|a half|a quarter|a third|an eighth|three quarters|two thirds) (teaspoon|tablespoon|cup|pound|ounce)s?\b/g, (m, and, n, u) => {
      if (and) return m;
      if (n === "a half") return `half a ${u}`;
      if (n === "three quarters" || n === "two thirds") return `${n} of a ${u}`;
      return `${n} ${u}`;
    })
    .replace(/°F/g, " degrees")
    .replace(/°C/g, " degrees Celsius")
    .replace(/°/g, " degrees");
}

/** A few questions to show before anything is asked, made from this recipe. */
export function exampleQuestions(recipe: Recipe): string[] {
  const out: string[] = [];
  const spice = recipe.ingredients.find((i) => /salt|sugar|soy|sauce|oil|butter|flour|garlic/i.test(i.name)) ?? recipe.ingredients[0];
  if (spice) out.push(`How much ${findSwap(clean(spice.name))?.name ?? displayName(spice)}?`);
  if (findTemps(recipe).some((t) => !t.internal)) out.push("What temperature is the oven?");
  else if (recipe.instructions.length) out.push("What's next?");
  const swappable = recipe.ingredients
    .filter((i) => i.category !== "meat")
    .map((i) => findSwap(clean(i.name)))
    .find(Boolean);
  if (swappable) out.push(`No ${swappable.name}, what can I use?`);
  return out.slice(0, 3);
}
