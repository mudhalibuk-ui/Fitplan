# FitPlan Somalia — Food Database & Customer UI Audit Inventory

**Audit Date:** 2026-12-19
**Status:** Baseline audit prior to UI & catalog expansion (no nutrition values altered without evidence).

---

## 1. Sources Inspected
- `src/lib/fitplanClinical.ts` (`RAW_INGREDIENTS`: 7, `COOKED_INGREDIENTS`: 15, `FERMENTED_STARTERS`: 1, `SOMALI_FOOD_COMPOSITION` aliases: 17, `MEAL_RECIPES`: 12)
- `src/lib/fitplanDomain.ts` (`EXPANDED_SOMALI_FOODS`: 35 records prior to upgrade, `DOMAIN_RECIPES`: 15 prior to upgrade)
- `public/assets/aistudio/gemini-code-1796374329003_5455ff16.html`:
  - `SOMALI_FOOD_DB` (lines 2690–2744)
  - `SOMALI_PLATE_RECIPES` (lines 2746–2917)
  - `mealDatabase` customer onboarding choices (lines 1305–1598: **only 5 breakfast, 4 lunch, 5 dinner, 5 snack, 4 drink bundled combo cards**)
  - `renderMultiMealStep`, `renderDinnerAndSnacksStep`, `renderPreferencesFinalStep`, `getMealGramBreakdown`

---

## 2. Baseline Inventory — Database vs Customer UI (Before Upgrade)

> **Key Baseline Gap:** Before this upgrade, `EXPANDED_SOMALI_FOODS` and `DOMAIN_RECIPES` were **not exposed directly** in the customer-facing iframe UI. Customers could only tick broad combo cards in `mealDatabase`, could not search by Somali/English name, could not enter custom gram portions, could not inspect composite recipe ingredients before selecting, could not mark foods as liked/disliked/unavailable, and could not switch between Automatic Meal Plan and My Food Choice directly in the meal selector.

| Food ID | Somali Name | English Name | Category | State | Nutrition Data? | Quality Status | Baseline Customer UI? | Gram Portions? | Auto / My Choice? |
|---|---|---|---|---|---|---|---|---|---|
| `whole_wheat_flour_raw` | Bur Qamadi Dhan | Whole-Wheat Flour | Canjeero / Flour | `raw` | Yes | `reference` | Indirect (bundled combo) | No (auto-scaled only) | No UI selector |
| `white_wheat_flour_raw` | Bur Cad | All-Purpose White Flour | Canjeero / Flour | `raw` | Yes | `reference` | Indirect (bundled combo) | No | No UI selector |
| `ground_maize_raw` | Galley La Shiiday | Ground Maize / Cornmeal | Starter / Grain | `raw` | Yes | `reference` | Hidden | No | No UI selector |
| `water_zero_kcal` | Biyo Nadiif Ah | Water | Water | `raw` | Yes (0 kcal) | `reference` | Text mention only | No | No UI selector |
| `saliid_cooking_raw` | Saliid Cunto / Saytuun | Vegetable / Olive Oil | Oil / Fat | `raw` | Yes | `reference` | Indirect (recipe line) | No | No UI selector |
| `saliid_macsaro` | Saliid Macsaro | Sesame Oil | Oil / Fat | `raw` | Yes | `reference` | Hidden | No | No UI selector |
| `khudaar_mixed_raw` | Khudaar Cusub | Mixed Fresh Vegetables | Side / Salad | `raw` | Yes | `reference` | Generic mention | No | No UI selector |
| `miro_mixed_raw` | Miro (composite) | Mixed Tropical Fruit | Snack / Side | `raw` | Yes | `reference` | Generic mention | No | No UI selector |
| `rooti_wheat_cooked` | Rooti Qamadi | Wheat Bread, baked | Breakfast / Rooti | `cooked` | Yes | `reference` | Indirect combo | No | No UI selector |
| `rooti_white_commercial` | Rooti Cad oo Suuqa | Commercial White Bread | Breakfast / Rooti | `cooked` | Yes | `reference` | Hidden | No | No UI selector |
| `muufo_cooked` | Muufo Somali | Somali Flatbread (Muufo) | Lunch / Dinner | `cooked` | Yes | `provisional` | Hidden | No | No UI selector |
| `sabaayad_cooked` | Sabaayad / Kimis | Layered Flatbread | Lunch / Dinner | `cooked` | Yes | `provisional` | Hidden | No | No UI selector |
| `fuul_fava_cooked` | Fuul Karsan | Fava / Broad Beans | Legumes | `cooked` | Yes | `reference` | Bundled with Digir | No | No UI selector |
| `digir_cad_cowpea_cooked` | Digir Cad | Cowpeas, boiled | Legumes | `cooked` | Yes | `reference` | Hidden (merged label) | No | No UI selector |
| `digir_kidney_cooked` | Digir Cas | Red Kidney Beans, boiled | Legumes | `cooked` | Yes | `reference` | Hidden (merged label) | No | No UI selector |
| `garow_chickpeas_cooked` | Garow / Xumus | Chickpeas, boiled | Legumes | `cooked` | Yes | `reference` *(FDC conflict flagged)* | Hidden | No | No UI selector |
| `cambuulo_cooked` | Cambuulo | Beans & Whole Maize Mix | Dinner / Traditional | `cooked` | Yes | `estimated` | Bundled combo | No | No UI selector |
| `misir_lentils_cooked` | Misir Karsan | Lentils, boiled | Legumes | `cooked` | Yes | `reference` | Bundled combo | No | No UI selector |
| `bariis_basmati_cooked` | Bariis Basmati Cad | Plain White Rice, boiled | Lunch / Dinner | `cooked` | Yes | `reference` | Generic combo | No | No UI selector |
| `bariis_iskukaris_est` | Bariis Isku-karis | Somali Spiced Rice | Lunch / Dinner | `cooked` | Yes | `estimated` | Hidden | No | No UI selector |
| `baasto_spaghetti_cooked` | Baasto / Spaghetti | Spaghetti, cooked | Lunch / Dinner | `cooked` | Yes | `reference` | Generic combo | No | No UI selector |
| `qamadi_bulgur_cooked` | Qamadi Jajaban (Bulgur) | Cracked Wheat / Bulgur | Lunch / Dinner | `cooked` | Yes | `reference` | **MISLABELED** in HTML `mealDatabase.lunch[2]` title (`Digir / Misir / Cambuulo` while `plateType` was `qamadi_camel`) | No | No UI selector |
| `soor_maize_cooked` | Soor Galley | Maize Porridge / Soor | Lunch / Dinner | `cooked` | Yes | `estimated` | Hidden | No | No UI selector |
| `soor_sorghum_cooked` | Soor Masaggo | Sorghum Porridge / Soor | Lunch / Dinner | `cooked` | Yes | `estimated` | Hidden | No | No UI selector |
| `baradho_karsan_cooked` | Baradho Karsan | Boiled Potato | Lunch / Side | `cooked` | Yes | `reference` | Bundled combo | No | No UI selector |
| `hilib_ari_cooked` | Hilib Ari | Goat Meat, cooked | Protein | `cooked` | Yes | `reference` | Generic `"Hilib"` | No | No UI selector |
| `hilib_geel_cooked` | Hilib Geel | Camel Meat, cooked | Protein | `cooked` | Yes | `estimated` | Generic `"Hilib"` | No | No UI selector |
| `hilib_lo_cooked` | Hilib Lo’ | Beef, cooked | Protein | `cooked` | Yes | `reference` | Generic `"Hilib"` | No | No UI selector |
| `beer_ari_cooked` | Beer Ari | Goat Liver, cooked | Breakfast Protein | `cooked` | Yes | `provisional` | Generic `"Beer"` | No | No UI selector |
| `beer_geel_cooked` | Beer Geel | Camel Liver, cooked | Breakfast Protein | `cooked` | Yes | `provisional` | Generic `"Beer"` | No | No UI selector |
| `beer_lo_cooked` | Beer Lo’ | Beef Liver, cooked | Breakfast Protein | `cooked` | Yes | `reference` | Generic `"Beer"` | No | No UI selector |
| `digaag_skinless_cooked` | Digaag | Chicken Breast, roasted | Protein | `cooked` | Yes | `reference` | Combo card | No | No UI selector |
| `kalluun_grilled_cooked` | Kalluun Duban | Marine Fish avg, grilled | Protein | `cooked` | Yes | `reference` (clinical) | Generic `"Kalluun"` | No | No UI selector |
| `kalluun_tuna_cooked` | Kalluun Tuna / Yuumbi | Tuna, grilled | Protein | `cooked` | Yes | `reference` | Hidden | No | No UI selector |
| `kalluun_kingfish_cooked` | Kalluun Garan / Kingfish | Kingfish, grilled | Protein | `cooked` | Yes | `estimated` | Hidden | No | No UI selector |
| `kalluun_tilapia_cooked` | Kalluun Tilapia | Tilapia, grilled | Protein | `cooked` | Yes | `reference` | Hidden | No | No UI selector |
| `ukun_boiled_cooked` | Ukun La Kariyey | Whole Egg, boiled | Protein / Snack | `cooked` | Yes | `reference` | Combo card | No | No UI selector |
| `caano_whole_fresh` | Caano Lo’ (3.25%) | Whole Milk | Dairy / Drink / Snack | `cooked` | Yes | `reference` | Combo card | No | No UI selector |
| `yoogarti_plain` | Yoogarti Caadi ah | Plain Yogurt | Snack / Dairy | `cooked` | Yes | `reference` | Hidden (text mention only) | No | No UI selector |
| `boorash_water_cooked` | Boorash / Oats | Oatmeal cooked in water | Breakfast / Dinner | `cooked` | Yes | `reference` | Combo card | No | No UI selector |
| `suugo_tomato_onion_cooked` | Suugo Yaanyo & Basal | Light Tomato-Onion Sauce | Sauce / Addition | `cooked` | Yes | `estimated` | Indirect | No | No UI selector |
| `shaah_sade_no_sugar` | Shaah Sade / Bigays | Black Tea (plain) | Drink | `cooked` | Yes | `reference` | Combo `"Shaah"` | No | No UI selector |
| `qaxwo_black_no_sugar` | Qaxwo / Coffee Madow | Black Coffee (plain) | Drink | `cooked` | Yes | `reference` | Combo `"Qaxwo / Coffee"` | No | No UI selector |
| `cappuccino_unsweetened` | Cappuccino | Cappuccino (unsweetened) | Drink | `cooked` | Yes | `estimated` | Hidden | No | No UI selector |
| `moos_banana` | Moos | Banana | Snack / Side | `raw` | Yes | `reference` | Hidden inside `"Miro"` | No | No UI selector |
| `tufaax_apple` | Tufaax | Apple | Snack | `raw` | Yes | `reference` | Hidden inside `"Miro"` | No | No UI selector |
| `cambe_mango` | Cambe | Mango | Snack | `raw` | Yes | `reference` | Hidden inside `"Miro"` | No | No UI selector |
| `babaay_papaya` | Babaay | Papaya | Snack | `raw` | Yes | `reference` | Hidden inside `"Miro"` | No | No UI selector |
| `timir_dates` | Timir | Dates, pitted | Snack | `raw` | Yes | `reference` | Hidden | No | No UI selector |
| `laws_peanuts` | Laws / Loos | Peanuts, roasted | Snack | `cooked` | Yes | `reference` | Combo card | No | No UI selector |
| `buskud_plain` | Buskud Fudud | Plain Dry Biscuit | Snack | `cooked` | Yes | `provisional` | Hidden | No | No UI selector |
| `avocado_raw` | Avocado | Avocado, raw | Side | `raw` | Yes | `reference` | Hidden | No | No UI selector |

---

## 3. Missing Foods & Composite Recipes (Identified vs Requested Catalog)

### Missing Individual Foods
1. `rooti_homemade_somali` — Homemade Somali rooti (distinct from commercial white & whole-wheat bread) — **add as `provisional`**.
2. `caano_lowfat` — Low-fat cow milk (for drinks, oats, snacks) — **add as `reference`**.
3. `caano_geel_fresh` — Camel milk (distinct from cow milk) — **add as `provisional`** (local seasonal measurement pending).
4. `sonkor_white` — Sugar (separately measurable addition for drinks/porridge) — **add as `reference`**.
5. `malab_honey` — Honey (separately measurable addition for oats/drinks) — **add as `reference`**.
6. `bariis_suugo_est` — Tomato rice / sugo rice base — **add as `estimated`**.
7. `bariis_surbiyaan_est` — Surbiyaan / zurbian spiced rice base — **add as `provisional`**.
8. `baasto_makarooni_cooked` — Makarooni (distinct pasta shape/label from spaghetti) — **add as `reference`**.
9. `coffee_brewed_plain` — Brewed coffee (distinct searchable item alongside Somali `qaxwo`) — **add as `reference`**.
10. `basbaas_green_chili` — Green chili / hot sauce side — **add as `estimated`**.
11. `liin_dhanaan_raw` — Lemon wedge / fresh lemon juice — **add as `reference`**.
12. `maraq_light_broth` — Light broth / soup base — **add as `provisional`**.

### Missing Composite Recipes
- **Breakfast:** `boorash_moos` (oats + milk + banana), `boorash_miro` (oats + milk + mixed fruit)
- **Lunch / Heavy Dinner:** `bariis_suugo_protein`, `bariis_surbiyaan_meat`, `baasto_suugo_protein`, `baasto_makarooni_meat`, `sabaayad_suqaar`, `suqaar_khudaar_est`
- **Light Dinner:** `dinner_milk_egg`, `dinner_protein_veg`, `dinner_bread_protein_veg`, `dinner_light_soup`, `dinner_grilled_fish_salad`, `dinner_oats_milk`, `dinner_cambuulo`, `dinner_beans_salad`
- **Heavy Dinner aliases/options:** `dinner_rice_protein`, `dinner_pasta_protein`

---

## 4. Discrepancies, Mislabeled UI Items & Conflicts (Documented — Not Silently Altered)
1. **UI Mislabel Found in HTML `mealDatabase`:** `lunch[2]` (`plateType: 'qamadi_camel'`) and `dinner[4]` (`plateType: 'qamadi_camel'`) still displayed `"Digir / Misir / Cambuulo + Hilib / Kalluun + Khudaar"` in the customer onboarding cards even though the recipe calculates `qamadi_bulgur + hilib_geel`. **Fix UI label only — preserve `qamadi_camel` ID & values.**
2. **HTML vs TS Nutrition Drift (Documented, NOT silently overwritten):**
   - `ground_maize_raw`: HTML `361 kcal, 6.9g P, 76.8g C, 3.9g F` vs TS `362 kcal, 8.1g P, 76.9g C, 3.6g F`.
   - `suugo`: HTML `48 kcal, 1.5g P, 7.4g C, 1.4g F` vs TS `36 kcal, 1.3g P, 7.4g C, 0.2g F` (oil tracked separately).
   - `cambuulo`: HTML `129 kcal, 5.5g P, 25.1g C, 0.8g F, 4.8g fiber` (cowpeas+maize) vs TS `118 kcal, 5.6g P, 22.4g C, 0.9g F, 5.1g fiber` (kidney beans+maize).
3. **USDA FDC Conflict Flag (Unchanged Pending Verification):** Both `garow_chickpeas_cooked` (`FDC 173757/173756`) and `digir_cad_cowpea_cooked` (`FDC 173757`) cite `FDC 173757`. Documented in `/docs/somali-nutrition-and-clinical-review.md`.
4. **Canjeero Starter Consistency:** `FERMENTED_STARTERS.maize_water_starter` in TS properly specifies ground maize + water only (`containsWheatFlour: false`, 0g griddle oil unless added).
