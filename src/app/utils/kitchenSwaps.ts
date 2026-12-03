// Quick swaps for the voice helper: "I don't have basil, what can I use?"
//
// Each swap has a general answer, and can have a better answer for a type of
// food (Asian, Latin, Italian, Mediterranean, Indian) or for baking. The helper
// works out the type of food from the recipe and picks the best fit.

export type FoodStyle = "asian" | "latin" | "italian" | "mediterranean" | "indian" | "american" | "baking";

export interface Swap {
  /** Names people say for it, lowercase and singular. The longest match wins. */
  names: string[];
  general: string;
  for?: Partial<Record<FoodStyle, string>>;
}

export const SWAPS: Swap[] = [
  // Herbs
  {
    names: ["basil"],
    general: "Use fresh oregano or parsley, or dried basil: 1 teaspoon dried for each tablespoon fresh, added while it cooks.",
    for: {
      asian: "Thai basil is best if you have it. Otherwise regular basil, mint, or cilantro, or a mix of mint and cilantro.",
      italian: "Fresh parsley with a pinch of oregano, or dried basil: 1 teaspoon dried for each tablespoon fresh. For pesto, use spinach or arugula.",
    },
  },
  { names: ["thai basil"], general: "Regular basil with a few mint leaves. Cilantro works too." },
  {
    names: ["cilantro", "coriander leaf", "fresh coriander"],
    general: "Flat-leaf parsley with a squeeze of lime.",
    for: {
      asian: "Thai basil or mint, or sliced scallion greens, with a squeeze of lime.",
      latin: "Flat-leaf parsley with a squeeze of lime, or sliced scallion greens.",
      indian: "Fresh mint, or parsley with a squeeze of lemon.",
    },
  },
  { names: ["parsley"], general: "Cilantro, celery leaves, or chives. If it's only a garnish, you can leave it out." },
  { names: ["mint"], general: "Basil works well. In a salad, parsley with a little lemon zest." },
  { names: ["thyme"], general: "Oregano or Italian seasoning, or a little rosemary. Dried: 1 teaspoon for each tablespoon fresh." },
  { names: ["rosemary"], general: "Thyme, or a little sage. Dried: 1 teaspoon for each tablespoon fresh." },
  { names: ["oregano"], general: "Marjoram or thyme. In Italian food, basil works too." },
  { names: ["dill"], general: "Tarragon or fennel fronds. In a pinch, parsley with a little lemon." },
  { names: ["sage"], general: "Thyme or rosemary, using a little less." },
  { names: ["bay leaf"], general: "Just leave it out, or add a pinch of dried thyme." },
  { names: ["chive"], general: "The green part of a scallion, sliced thin." },

  // Onions and aromatics
  {
    names: ["scallion", "green onion", "spring onion"],
    general: "Chives, or a little finely chopped shallot or red onion (about half as much).",
    for: {
      asian: "Chives are best, garlic chives if you have them. Or very thinly sliced shallot, or leek greens if it gets cooked.",
    },
  },
  { names: ["shallot"], general: "Red or yellow onion, about the same amount, with a tiny bit of garlic." },
  { names: ["onion"], general: "Shallots or leeks. Or 1 teaspoon onion powder for each small onion." },
  { names: ["garlic", "garlic clove"], general: "For each clove: 1/8 teaspoon garlic powder or 1/2 teaspoon jarred minced garlic." },
  {
    names: ["ginger", "fresh ginger"],
    general: "1/4 teaspoon ground ginger for each tablespoon of fresh.",
    for: { asian: "1/4 teaspoon ground ginger for each tablespoon of fresh. Stir it into the sauce so it doesn't burn. Galangal works too if you have it." },
  },
  { names: ["lemongrass"], general: "Zest of 1 lemon for each stalk, with a little fresh ginger." },
  {
    names: ["jalapeno", "jalapeño"],
    general: "A serrano (hotter, use less), or a pinch of red pepper flakes.",
    for: { asian: "A Thai chili (much hotter, use less), or red pepper flakes." },
  },

  // Asian pantry
  { names: ["soy sauce"], general: "Tamari (same taste, gluten-free) or coconut aminos (a bit sweeter, use a little more). In a pinch, fish sauce, about a third as much." },
  { names: ["tamari"], general: "Soy sauce, 1 to 1." },
  { names: ["fish sauce"], general: "Soy sauce with a squeeze of lime, or one mashed anchovy. For vegetarian, soy sauce with a pinch of sugar." },
  { names: ["oyster sauce"], general: "Hoisin with a splash of soy sauce (use a bit less, it's sweeter), or soy sauce with a pinch of sugar." },
  { names: ["hoisin"], general: "Oyster sauce with a little honey, or soy sauce mixed with peanut butter and honey." },
  { names: ["sesame oil", "toasted sesame oil"], general: "Nothing tastes quite like it. Use a neutral oil and sprinkle toasted sesame seeds on at the end." },
  { names: ["rice vinegar", "rice wine vinegar"], general: "Apple cider vinegar or white wine vinegar with a pinch of sugar. Plain white vinegar works too, but use a little less since it's sharper." },
  { names: ["mirin"], general: "Dry sherry or white wine with 1/2 teaspoon sugar per tablespoon. Or rice vinegar with the same pinch of sugar." },
  { names: ["sake", "shaoxing", "shaoxing wine", "rice wine", "cooking wine"], general: "Dry sherry is closest, or a dry white wine. No alcohol: chicken broth with a splash of rice vinegar." },
  { names: ["gochujang"], general: "Sriracha or another chili paste mixed with a little miso and a pinch of sugar." },
  { names: ["sriracha", "sambal", "chili garlic sauce"], general: "Sambal oelek, chili garlic sauce, or any hot sauce with a pinch of sugar." },
  { names: ["miso"], general: "Soy sauce or tamari, about half as much. For creaminess, tahini with a pinch of salt." },
  {
    names: ["coconut milk"],
    general: "Heavy cream or half-and-half. Or plain yogurt stirred in at the end, off the heat.",
    for: { indian: "Heavy cream, or plain yogurt stirred in off the heat so it doesn't split." },
  },

  // Vinegars, citrus, wine
  {
    names: ["white wine vinegar"],
    general: "Red wine vinegar, champagne vinegar, or apple cider vinegar, 1 to 1.",
    for: {
      asian: "Rice vinegar is perfect here, use a little more since it's milder. Regular white vinegar works too, use a little less.",
      latin: "Apple cider vinegar, or fresh lime juice.",
      italian: "Red wine vinegar, white balsamic, or lemon juice.",
    },
  },
  { names: ["red wine vinegar"], general: "White wine vinegar or sherry vinegar. Or balsamic with a splash of water, since it's sweeter." },
  { names: ["apple cider vinegar", "cider vinegar"], general: "White wine vinegar or rice vinegar. Lemon juice in a pinch." },
  { names: ["balsamic", "balsamic vinegar"], general: "Red wine vinegar with a pinch of sugar or a drizzle of honey." },
  {
    names: ["white vinegar", "distilled vinegar", "vinegar"],
    general: "Apple cider, rice or white wine vinegar (milder, so use a little more). Lemon juice works in dressings.",
    for: { asian: "Rice vinegar, or apple cider vinegar with a pinch of sugar.", latin: "Apple cider vinegar or lime juice." },
  },
  {
    names: ["lemon juice", "lemon"],
    general: "Lime juice, 1 to 1. Or white wine vinegar, about half as much.",
    for: { asian: "Lime juice, or a little rice vinegar.", latin: "Lime juice, 1 to 1." },
  },
  {
    names: ["lime juice", "lime"],
    general: "Lemon juice, 1 to 1.",
    for: { asian: "Lemon juice, 1 to 1. A splash of rice vinegar adds the same sourness." },
  },
  {
    names: ["white wine", "dry white wine"],
    general: "Chicken or vegetable broth with a splash of white wine vinegar or lemon juice. Dry vermouth works too.",
    for: { asian: "Shaoxing wine or dry sherry if you have it. Otherwise broth with a splash of rice vinegar." },
  },
  { names: ["red wine"], general: "Beef broth with a splash of red wine vinegar or balsamic." },

  // Fats and dairy
  {
    names: ["butter", "unsalted butter", "salted butter"],
    general: "Olive oil or a neutral oil, about 3/4 as much.",
    for: { baking: "Margarine or coconut oil, 1 to 1. Or a neutral oil, 3/4 as much; it will be a little softer." },
  },
  {
    names: ["vegetable oil", "canola oil", "neutral oil", "oil"],
    general: "Any neutral oil: canola, avocado, grapeseed. For sautéing, butter or olive oil works.",
    for: { baking: "Melted butter, 1 to 1. Or replace half of it with applesauce." },
  },
  { names: ["olive oil", "extra virgin olive oil"], general: "Avocado oil or another neutral oil. For cooking, butter works too." },
  { names: ["ghee"], general: "Butter, or butter with a splash of oil so it doesn't burn as fast." },
  {
    names: ["egg"],
    general: "For holding things together, like meatballs or patties: a few tablespoons of breadcrumbs with a splash of milk, or 1 tablespoon ground flaxseed mixed with 3 tablespoons water.",
    for: { baking: "For each egg: 1 tablespoon ground flaxseed mixed with 3 tablespoons water (wait 5 minutes), or 1/4 cup applesauce or mashed banana." },
  },
  { names: ["milk", "whole milk"], general: "Any plant milk, 1 to 1 (oat or soy work best). Or half water, half yogurt or cream." },
  { names: ["buttermilk"], general: "Put 1 tablespoon lemon juice or white vinegar in a cup, fill with milk, and wait 5 minutes." },
  {
    names: ["heavy cream", "cream", "whipping cream", "double cream"],
    general: "Half-and-half for sauces (don't let it boil hard), or 3/4 cup milk with 1/4 cup melted butter. It won't whip.",
    for: { asian: "Coconut milk or coconut cream.", indian: "Coconut cream, or cashews blended with water." },
  },
  {
    names: ["sour cream"],
    general: "Plain Greek yogurt, 1 to 1.",
    for: { latin: "Mexican crema, or plain Greek yogurt with a squeeze of lime." },
  },
  {
    names: ["greek yogurt", "yogurt", "plain yogurt"],
    general: "Sour cream, 1 to 1.",
    for: { indian: "Sour cream, or coconut cream with a squeeze of lemon." },
  },
  { names: ["cream cheese"], general: "Mascarpone. In dips, Greek yogurt or blended cottage cheese." },
  { names: ["mayonnaise", "mayo"], general: "Plain Greek yogurt or sour cream." },

  // Cheese
  { names: ["parmesan", "parmigiano", "parmigiano reggiano"], general: "Pecorino Romano (saltier, use a little less) or Grana Padano. For dairy-free, nutritional yeast." },
  { names: ["pecorino", "pecorino romano"], general: "Parmesan, with a little extra salt." },
  { names: ["mozzarella"], general: "Provolone, Monterey Jack or fontina." },
  { names: ["feta"], general: "Goat cheese, cotija, or ricotta salata." },
  { names: ["cotija", "queso fresco"], general: "Crumbled feta, or a little Parmesan." },
  { names: ["cheddar"], general: "Colby, Monterey Jack or Gouda." },
  { names: ["ricotta"], general: "Cottage cheese blended smooth, or mascarpone." },

  // Baking and thickening
  {
    names: ["flour", "all purpose flour", "all-purpose flour"],
    general: "For thickening a sauce: 1 tablespoon cornstarch instead of 2 tablespoons flour.",
    for: { baking: "Bread flour works 1 to 1 (a bit chewier). For cake flour, take out 2 tablespoons per cup and add 2 tablespoons cornstarch." },
  },
  {
    names: ["cornstarch", "corn starch", "cornflour"],
    general: "Flour, twice as much, and cook a couple of minutes longer. Or arrowroot or potato starch, 1 to 1.",
    for: { asian: "Potato starch or tapioca starch, 1 to 1. Great for crispy coatings too." },
  },
  { names: ["baking powder"], general: "For each teaspoon: 1/4 teaspoon baking soda plus 1/2 teaspoon cream of tartar." },
  { names: ["baking soda"], general: "Baking powder, 3 times as much, and use a little less salt." },
  { names: ["brown sugar"], general: "White sugar with 1 tablespoon molasses per cup. Or plain white sugar; it'll be a little less chewy." },
  {
    names: ["sugar", "white sugar", "granulated sugar"],
    general: "Honey or maple syrup, about 3/4 as much.",
    for: { asian: "Honey, or brown or palm sugar, 1 to 1.", baking: "Honey or maple syrup, 3/4 as much, and cut the other liquid by a few tablespoons." },
  },
  {
    names: ["honey"],
    general: "Maple syrup or agave, 1 to 1.",
    for: { asian: "Maple syrup, or brown sugar dissolved in a splash of water." },
  },
  { names: ["maple syrup"], general: "Honey, or brown sugar dissolved in a little water." },
  { names: ["vanilla", "vanilla extract"], general: "Maple syrup, the same amount, or almond extract, half as much." },
  { names: ["breadcrumb", "bread crumb", "panko"], general: "Crushed crackers, crushed cornflakes, or oats pulsed fine. Panko and regular breadcrumbs swap 1 to 1." },

  // Broths and sauces
  { names: ["chicken broth", "chicken stock"], general: "Vegetable broth, or water with a bouillon cube. A splash of soy sauce in water adds depth." },
  { names: ["vegetable broth", "vegetable stock"], general: "Chicken broth, or water with a bouillon cube." },
  { names: ["beef broth", "beef stock"], general: "Chicken broth with a splash of soy sauce or Worcestershire." },
  { names: ["tomato paste"], general: "For each tablespoon: 3 tablespoons tomato sauce or ketchup, simmered a little longer." },
  { names: ["crushed tomato", "canned tomato", "diced tomato", "tomato sauce"], general: "Any canned tomatoes, mashed or blended. Or tomato paste thinned with water." },
  { names: ["worcestershire", "worcestershire sauce"], general: "Soy sauce with a splash of vinegar and a pinch of sugar." },
  { names: ["dijon", "dijon mustard"], general: "Whole-grain or spicy brown mustard. Yellow mustard works but is milder." },
  { names: ["capers"], general: "Chopped green olives." },
  { names: ["anchovy"], general: "A splash of fish sauce, or a little miso." },
  { names: ["tahini"], general: "Peanut butter or sunflower seed butter, thinned with a little oil." },
  { names: ["peanut butter"], general: "Almond butter, sunflower seed butter, or tahini." },

  // Spices
  {
    names: ["red pepper flake", "chili flake", "crushed red pepper"],
    general: "Cayenne, about half as much, or a fresh chili.",
    for: { asian: "Gochugaru (milder), a spoon of chili oil, or a little sriracha." },
  },
  { names: ["cayenne"], general: "Red pepper flakes or hot sauce, a little at a time." },
  {
    names: ["cumin"],
    general: "Ground coriander with a pinch of chili powder, or caraway seeds.",
    for: { latin: "Chili powder, which already has cumin in it.", indian: "Garam masala or curry powder, a little less." },
  },
  { names: ["chili powder"], general: "For each tablespoon: 2 teaspoons paprika, 1/2 teaspoon cumin, 1/4 teaspoon garlic powder and a pinch of cayenne." },
  { names: ["paprika", "smoked paprika"], general: "Smoked or sweet paprika swap for each other. Chili powder works but is spicier." },
  { names: ["garam masala"], general: "Curry powder. Or cumin and coriander with a pinch of cinnamon and cloves." },
  { names: ["curry powder"], general: "Garam masala with a pinch of turmeric." },
  { names: ["cinnamon"], general: "Allspice or nutmeg, about half as much." },
  { names: ["nutmeg"], general: "Mace, or a pinch of cinnamon or allspice." },

  // Proteins
  { names: ["chicken thigh"], general: "Chicken breast works. Cook it a few minutes less so it stays juicy." },
  { names: ["chicken breast"], general: "Chicken thighs work and stay juicier. Cook them a few minutes longer." },
  { names: ["ground beef"], general: "Ground turkey or pork, 1 to 1. Add a little oil with turkey since it's lean." },
  { names: ["ground pork"], general: "Ground chicken or turkey with a little extra oil, or ground beef." },
];

/** Every name, longest first, so "white wine vinegar" wins over "white wine". */
export const SWAP_NAMES: { name: string; swap: Swap }[] = SWAPS.flatMap((swap) =>
  swap.names.map((name) => ({ name, swap })),
).sort((a, b) => b.name.length - a.name.length);
