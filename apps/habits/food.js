import { addDays, toDate } from './logic.js';
// Macros are per serve, added up from standard food-table values, so treat them as about right. Never reuse an id: saved days point at it.
// In SNACKS, g is the rough weight of one serve, so Food can offer grams.
// Ingredients: [amount for one serve, unit, name].
export const RECIPES = {
  burrito: { name: "Chicken burrito bowl", time: '35 min', micros: 'vitamin C, folate, magnesium', kcal: 1200, p: 88, c: 119, f: 41, fibre: 23, keep: "Keeps 3 days in the fridge, toppings separate.",
    items: [[240, "g", "chicken breast"], [250, "g", "cooked brown rice"], [125, "g", "drained black beans"], [100, "g", "frozen capsicum and corn"], [40, "g", "spinach"], [0.5, "", "avocado"], [30, "g", "grated cheese"], [40, "g", "Greek yoghurt"], [60, "g", "salsa"], [2, "tsp", "olive oil"]],
    steps: ["Toss the chicken in the oil with cumin, smoked paprika, garlic powder and salt.", "Bake at 200°C for 20 to 25 minutes, until 75°C inside. Slice.", "Heat the rice, beans and vegetables, then add the chicken.", "Top with the cold ingredients when you eat."] },
  chilli: { name: "Beef chilli on baked potatoes", time: '45 min', micros: 'iron, zinc, B12, vitamin C, potassium', kcal: 1180, p: 90, c: 139, f: 31, fibre: 25, keep: "Chilli keeps 3 days in the fridge and freezes well.",
    items: [[250, "g", "extra lean beef mince"], [125, "g", "drained kidney beans"], [200, "g", "tinned tomatoes"], [100, "g", "capsicum, diced"], [60, "g", "onion, diced"], [500, "g", "potatoes, skin on"], [30, "g", "grated cheese"], [60, "g", "Greek yoghurt"], [1, "tsp", "olive oil"]],
    steps: ["Prick the potatoes. Microwave 8 to 10 minutes, then crisp at 220°C while you cook.", "Brown the onion and mince in the oil until no pink is left.", "Add capsicum, tomatoes, beans, chilli powder and cumin. Simmer 20 minutes.", "Split the potatoes, pile on the chilli, then the cheese and yoghurt."] },
  salmon: { name: "Salmon and sweet potato tray", time: '35 min', micros: 'omega-3, vitamin D, vitamin A, vitamin C', kcal: 1110, p: 79, c: 106, f: 43, fibre: 22, keep: "Best fresh. Leftovers keep 2 days in the fridge.",
    items: [[220, "g", "salmon fillet"], [400, "g", "sweet potato, cubed"], [200, "g", "broccoli"], [100, "g", "shelled edamame"], [100, "g", "Greek yoghurt"], [1, "tsp", "olive oil"], [0.5, "", "lemon"]],
    steps: ["Roast the sweet potato in the oil and salt at 210°C for 15 minutes.", "Add broccoli and salmon to the tray. Roast 12 to 15 minutes, until the fish flakes.", "Boil or microwave the edamame for 3 minutes.", "Mix the yoghurt with lemon, garlic and salt. Spoon it over everything."] },
  bolognese: { name: "Turkey and lentil bolognese", time: '35 min', micros: 'iron, folate, calcium, B vitamins', kcal: 1080, p: 87, c: 123, f: 27, fibre: 25, keep: "Sauce keeps 3 days in the fridge and freezes well.",
    items: [[220, "g", "lean turkey mince"], [110, "g", "dry wholemeal pasta"], [125, "g", "drained lentils"], [250, "g", "passata"], [100, "g", "mushrooms, chopped"], [80, "g", "carrot, grated"], [50, "g", "spinach"], [25, "g", "parmesan"], [1, "tsp", "olive oil"]],
    steps: ["Brown the mince in the oil until cooked through.", "Add mushrooms, carrot and garlic. Cook 5 minutes.", "Add passata, lentils and dried oregano. Simmer 15 minutes, then stir in the spinach.", "Boil the pasta, toss it through and top with parmesan."] },
  tikka: { name: "Chicken tikka tray with rice", time: '40 min', micros: 'iron, vitamin C, folate, vitamin K', kcal: 1050, p: 87, c: 116, f: 27, fibre: 16, keep: "Keeps 3 days in the fridge. Chill the rice within an hour.",
    items: [[280, "g", "skinless chicken thigh"], [125, "g", "drained chickpeas"], [200, "g", "cauliflower"], [60, "g", "spinach"], [40, "g", "tikka paste"], [100, "g", "Greek yoghurt"], [250, "g", "cooked basmati rice"]],
    steps: ["Mix the paste with half the yoghurt. Coat the chicken, chickpeas and cauliflower.", "Roast on one tray at 210°C for 25 to 30 minutes, until the chicken is 75°C inside.", "Stir the spinach through the hot tray until it wilts.", "Serve over the rice with the rest of the yoghurt."] },
  stirfry: { name: "Beef and udon stir-fry", time: '15 min', micros: 'iron, zinc, B12, vitamin C', kcal: 1040, p: 85, c: 107, f: 30, fibre: 16, keep: "Best fresh. Leftovers keep 2 days in the fridge.",
    items: [[240, "g", "lean rump steak, sliced"], [300, "g", "cooked udon noodles"], [300, "g", "frozen stir-fry vegetables"], [75, "g", "shelled edamame"], [1, "", "egg"], [1, "tsp", "honey"], [2, "tbsp", "salt-reduced soy sauce"], [2, "tsp", "sesame oil"]],
    steps: ["Sear the beef in half the oil on high heat for 2 minutes. Take it out.", "Stir-fry the vegetables and edamame for 4 minutes. Push aside and scramble the egg.", "Add noodles, soy, honey, ginger and garlic. Toss until hot.", "Return the beef for 30 seconds and finish with the rest of the oil."] },
  tuna: { name: "Tuna, egg and white bean plate", time: '10 min', micros: 'B12, selenium, folate, vitamin C', kcal: 1010, p: 91, c: 89, f: 29, fibre: 25, keep: "The no-cook day. Make it fresh.",
    items: [[190, "g", "drained tuna in springwater"], [240, "g", "drained cannellini beans"], [2, "", "boiled eggs"], [2, "thick slices", "wholegrain bread"], [200, "g", "tomatoes"], [40, "g", "rocket"], [30, "g", "olives"], [2, "tsp", "olive oil"]],
    steps: ["Boil the eggs for 8 minutes, or use ones from the fridge.", "Toss the beans, tomatoes, olives and rocket with the oil, lemon and pepper.", "Flake the tuna over the top and add the eggs.", "Toast the bread and pile it on."] },
};
export const SNACKS = {
  yoghurt: { name: "Yoghurt, oats and berries", what: "300 g high-protein yoghurt, 40 g oats, 100 g berries", g: 440, kcal: 380, p: 36, c: 48, f: 4 },
  shake: { name: "Whey shake and a banana", what: "1 scoop whey, 400 ml light milk", g: 550, kcal: 410, p: 39, c: 50, f: 7 },
  eggs: { name: "Eggs on toast", what: "2 eggs, 2 slices wholegrain toast", g: 180, kcal: 340, p: 21, c: 34, f: 12 },
  tunatoast: { name: "Tuna on toast", what: "95 g tin in springwater, 2 slices wholegrain toast", g: 175, kcal: 280, p: 27, c: 34, f: 3 },
  cottage: { name: "Cottage cheese and crackers", what: "200 g, 30 g crackers, tomato", g: 305, kcal: 310, p: 28, c: 31, f: 9 },
  pudding: { name: "Protein pudding", what: "200 g high-protein yoghurt, 1 scoop whey", g: 230, kcal: 240, p: 44, c: 11, f: 2 },
  edamame: { name: "Salted edamame", what: "150 g shelled, 3 minutes in the microwave", g: 150, kcal: 180, p: 18, c: 14, f: 8 },
  jerky: { name: "Jerky and an apple", what: "40 g beef jerky, 1 apple", g: 220, kcal: 190, p: 17, c: 29, f: 2 },
  nuts: { name: "Almonds and an apple", what: "30 g almonds, 1 apple", g: 210, kcal: 260, p: 7, c: 27, f: 15 },
  hummus: { name: "Hummus and carrots", what: "60 g hummus, 200 g carrots", g: 260, kcal: 230, p: 6, c: 27, f: 11 },
  chickpeas: { name: "Roasted chickpeas", what: "50 g, the crunchy one", g: 50, kcal: 190, p: 10, c: 25, f: 5 },
  popcorn: { name: "Air-popped popcorn", what: "30 g, the biggest bowl for the least", g: 30, kcal: 120, p: 4, c: 23, f: 1 },
};
// The daily target is the one set in Food. Without one, Food's own starting values.
export const dayTarget = goals => ({ kcal: Number(goals?.baseCalories) || 2000, p: Number(goals?.protein) || 100 });
// The day so far: the chosen lunch plus ticked snacks. Unknown ids are skipped.
export function dayFood(meal, snacks, aim) {
  const all = [RECIPES[meal], ...(Array.isArray(snacks) ? snacks : []).map(id => SNACKS[id])].filter(Boolean);
  const kcal = all.reduce((n, x) => n + x.kcal, 0), p = all.reduce((n, x) => n + x.p, 0);
  const say = kcal < aim.kcal - 250 ? 'Not enough yet. Add snacks, because running on empty is how the crash starts.' : p < aim.p - 15 ? 'Enough food, light on protein. Swap one snack for a higher-protein one.' : kcal > aim.kcal + 200 ? 'Over the target. Fine after long sport, otherwise drop one.' : 'That is the day covered.';
  return { kcal, p, say };
}

// A lunch holds from the day it is chosen (S.mealAt) to that Friday. Saturday starts without one.
const SINCE = '2027-01-01';   // the day this began: a lunch chosen before it has no mealAt, and earlier days were logged by hand
export function lunchOn(S, date) {
  const from = S.mealAt ?? SINCE, friday = addDays(from, 6 - (toDate(from).getDay() + 1) % 7);
  return Object.hasOwn(RECIPES, S.meal) && date >= from && date <= friday ? S.meal : null;
}
const entry = (uid, meal, x, grams) => {
  const per = n => n * 100 / grams;   // Food keeps values per 100 g
  return { uid, meal, name: x.name, brand: '', grams, servingGrams: grams, unit: 'serving', cal: per(x.kcal), protein: per(x.p), carbs: per(x.c), fat: per(x.f), micros: x.fibre ? { fiber: per(x.fibre) } : {} };
};
// Puts the lunch and the ticked snacks into Food's days. True when something changed.
// A day's `habits` remembers what was put there, so an entry the owner removed or resized in Food stays that way.
export function intoFood(F, S, today) {
  const yesterday = addDays(today, -1), week = S.mealAt ? Array.from({ length: 7 }, (_, i) => addDays(S.mealAt, i)) : [];
  let changed = false;
  for (const d of new Set([...week, yesterday, today])) {   // also the days on which nothing was opened
    if (d > today) continue;
    const had = F.days?.[d]?.habits ?? {}, want = { ...had }, lunch = S.mealAt || d === today ? lunchOn(S, d) : null, ticked = S.days?.[d]?.snacks;
    if (lunch) want.lunch = lunch;
    if (d >= yesterday && d >= SINCE) for (const id in SNACKS) if (Array.isArray(ticked) && ticked.includes(id)) want[id] = id; else delete want[id];
    const moved = ['lunch', ...Object.keys(SNACKS)].filter(k => had[k] !== want[k]), uid = k => `habits-${d}-${k}`;
    if (!moved.length) continue;
    const day = (F.days ??= {})[d] ??= { burned: 0, waterMl: 0, weight: null, entries: [] };
    day.entries = (day.entries ?? []).filter(e => !moved.some(k => e.uid === uid(k)));
    for (const k of moved) if (want[k]) day.entries.push(k === 'lunch'
      ? entry(uid(k), 'Lunch', RECIPES[lunch], RECIPES[lunch].items.reduce((n, [q, unit]) => unit === 'g' ? n + q : n, 0))
      : entry(uid(k), 'Snacks', SNACKS[k], SNACKS[k].g));
    if (Object.keys(want).length) day.habits = want; else delete day.habits;
    changed = true;
  }
  return changed;
}
