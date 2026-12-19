# FitPlan — Somali Nutrition Data & Clinical Review Preparation

**Document Status:** `PENDING_REVIEW` — Prepared for qualified registered dietitian / physician / physiotherapist review.
**Policy Notice:** No nutrition values were silently modified without evidence. No existing food IDs or recipe IDs were deleted or renamed. No laboratory results, clinical approvals, or reviewer sign-offs have been fabricated.

---

## 1. Complete Food Composition Audit

All values are **per 100 g edible portion** as currently stored in `src/lib/fitplanClinical.ts` (`RAW_INGREDIENTS`, `COOKED_INGREDIENTS`) and `src/lib/fitplanDomain.ts` (`EXPANDED_SOMALI_FOODS`).

### 1.1 Raw Ingredients (`src/lib/fitplanClinical.ts` — `RAW_INGREDIENTS`)

| Food ID | Somali Name | English Name | State | kcal | P (g) | C (g) | F (g) | Fiber (g) | Source / `sourceRefId` | Data Quality Status | Uncertainty / Review Flag |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| `whole_wheat_flour_raw` | Bur Qamadi Dhan (cayriin) | Whole-Wheat Flour, dry/raw | `raw` | 340 | 13.2 | 72.0 | 2.5 | 10.7 | USDA FDC `FDC 169720` | `reference` | Moisture & milling extraction vary across Somali local mills. `PENDING_REVIEW` |
| `white_wheat_flour_raw` | Bur Cad (cayriin) | All-Purpose White Wheat Flour, dry/raw | `raw` | 364 | 10.3 | 76.3 | 1.0 | 2.7 | USDA FDC `FDC 169761` | `reference` | Enrichment varies by local brand. `PENDING_REVIEW` |
| `ground_maize_raw` | Galley La Shiiday (cayriin) | Whole-Grain Cornmeal / Ground Maize, dry/raw | `raw` | 362 | 8.1 | 76.9 | 3.6 | 7.3 | USDA FDC / FAO-INFOODS `FDC 170288` | `reference` | **FLAG:** Cites `FAO-INFOODS` without specific regional table name. Also differs slightly from embedded HTML (`361 kcal, 6.9g P, 76.8g C, 3.9g F`). `PENDING_REVIEW` |
| `water_zero_kcal` | Biyo Nadiif Ah | Water | `raw` | 0 | 0 | 0 | 0 | 0 | Standard composition `WATER-0` | `reference` | Zero calories/macros. `PENDING_REVIEW` |
| `saliid_cooking_raw` | Saliid Cunto / Saytuun | Vegetable / Olive Cooking Oil | `raw` | 884 | 0 | 0 | 100.0 | 0 | USDA FDC `FDC 171413` | `reference` | 1 tsp ≈ 4.5 g; 1 tbsp ≈ 13.5 g. Confirm exact oil type if fatty acid profile is later added. `PENDING_REVIEW` |
| `khudaar_mixed_raw` | Khudaar Cusub (Yaanyo, Basal, Ansalaato) | Mixed Fresh Salad Vegetables, raw | `raw` | 24 | 1.4 | 4.5 | 0.2 | 2.1 | USDA FDC (composite) `FDC composite: tomato/onion/lettuce` | `reference` | **FLAG:** Composite average (no single FDC ID). Exact mix varies by household. `PENDING_REVIEW` |
| `miro_mixed_raw` | Miro (Moos / Babaay / Cambe) | Fresh Tropical Fruit Composite, raw | `raw` | 68 | 0.8 | 17.2 | 0.3 | 2.2 | USDA FDC (composite) `FDC composite: banana/papaya/mango` | `reference` | **FLAG:** Composite average (banana ~89 kcal vs papaya ~43 kcal). Individual fruits already exist in `EXPANDED_SOMALI_FOODS`. `PENDING_REVIEW` |

### 1.2 Cooked Base Ingredients (`src/lib/fitplanClinical.ts` — `COOKED_INGREDIENTS`)

| Food ID | Somali Name | English Name | State | kcal | P (g) | C (g) | F (g) | Fiber (g) | Source / `sourceRefId` | Data Quality Status | Uncertainty / Review Flag |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| `rooti_wheat_cooked` | Rooti Qamadi (duban) | Wheat Bread, baked | `cooked` | 252 | 9.0 | 46.5 | 3.1 | 4.2 | USDA FDC `FDC 172686` | `reference` | Local bakery sugar/oil & fibre vary. `PENDING_REVIEW` |
| `fuul_fava_cooked` | Fuul Karsan (saliid la’aan) | Fava / Broad Beans, boiled | `cooked` | 110 | 7.6 | 19.7 | 0.4 | 5.4 | USDA FDC `FDC 175199` | `reference` | Mash thickness/water affects density per cup. `PENDING_REVIEW` |
| `digir_kidney_cooked` | Digir Cas Karsan (saliid la’aan) | Red Kidney / Common Beans, boiled | `cooked` | 127 | 8.7 | 22.8 | 0.5 | 6.4 | USDA FDC `FDC 173740` | `reference` | Distinct from cowpeas (`digir_cad_cowpea_cooked`). `PENDING_REVIEW` |
| `cambuulo_cooked` | Cambuulo (Digir & Galley Karsan) | Cooked Beans & Whole Maize Mix | `cooked` | 118 | 5.6 | 22.4 | 0.9 | 5.1 | Calculated composite `CALC-CAMBUULO-50-50` | `estimated` | **FLAG:** Assumes 50/50 kidney beans + maize, 0 oil/sugar. Differs from HTML (`129 kcal, cowpeas + maize`). Measure locally. `PENDING_REVIEW` |
| `misir_lentils_cooked` | Misir Karsan (saliid la’aan) | Brown/Red Lentils, boiled | `cooked` | 116 | 9.0 | 20.1 | 0.4 | 7.9 | USDA FDC `FDC 172421` | `reference` | Water ratio varies. `PENDING_REVIEW` |
| `bariis_basmati_cooked` | Bariis Basmati Cad Karsan | White Long-Grain / Basmati Rice, boiled | `cooked` | 130 | 2.7 | 28.2 | 0.3 | 0.4 | USDA FDC `FDC 168878` | `reference` | Plain rice only; iskukaris oil tracked separately. `PENDING_REVIEW` |
| `baasto_spaghetti_cooked` | Baasto / Spaghetti Karsan | Spaghetti / Pasta, cooked | `cooked` | 158 | 5.8 | 30.9 | 0.9 | 1.8 | USDA FDC `FDC 169737` | `reference` | Oil/sauce tracked separately. `PENDING_REVIEW` |
| `hilib_ari_cooked` | Hilib Ari (baruur yar, karsan) | Goat Meat, cooked/roasted | `cooked` | 143 | 27.1 | 0.0 | 3.0 | 0.0 | USDA FDC `FDC 173869` | `reference` | Untrimmed/fried cuts hold more fat. `PENDING_REVIEW` |
| `hilib_lo_cooked` | Hilib Lo’ (baruur yar, karsan) | Lean Beef, braised/cooked | `cooked` | 215 | 27.5 | 0.0 | 11.2 | 0.0 | USDA FDC `FDC 174036` | `reference` | Fatty cuts can reach 260–320 kcal/100g. `PENDING_REVIEW` |
| `digaag_skinless_cooked` | Digaag (maqaar la’aan, duban) | Chicken Breast, roasted, skinless | `cooked` | 165 | 31.0 | 0.0 | 3.6 | 0.0 | USDA FDC `FDC 171477` | `reference` | Skin-on thighs/fried higher fat. `PENDING_REVIEW` |
| `kalluun_grilled_cooked` | Kalluun Duban (baruur yar) | Marine Fish / Tuna / Kingfish, grilled | `cooked` | 144 | 28.0 | 0.0 | 3.2 | 0.0 | USDA FDC / FAO Marine FCT `FDC 175159 / FAO Fish avg` | `reference` (in domain wrap absent — generic base) | **FLAG:** Composite marine avg; cites FAO without specific table/year. Prefer species-specific records where known. `PENDING_REVIEW` |
| `ukun_boiled_cooked` | Ukun La Kariyey | Whole Chicken Egg, hard-boiled | `cooked` | 147 | 12.6 | 1.1 | 9.9 | 0.0 | USDA FDC `FDC 173424` | `reference` | Medium egg ≈ 50 g edible. Confirm FDC ID vs local egg sizes. `PENDING_REVIEW` |
| `caano_whole_fresh` | Caano Lo’ / Caano Cusub (3.25%) | Whole Milk (fluid) | `cooked` | 61 | 3.2 | 4.8 | 3.3 | 0.0 | USDA FDC `FDC 171265` | `reference` | **FLAG:** Camel milk differs seasonally (~50–62 kcal/100g noted in code; needs local measurement & separate record). `PENDING_REVIEW` |
| `boorash_water_cooked` | Boorash / Oats Biyo Lagu Kariyey | Oatmeal Porridge, cooked with water | `cooked` | 71 | 2.5 | 12.0 | 1.5 | 1.7 | USDA FDC `FDC 173905` | `reference` | Milk/sugar tracked separately. `PENDING_REVIEW` |
| `suugo_tomato_onion_cooked` | Suugo Yaanyo & Basal (saliid la’aan/yar) | Light Tomato-Onion Sauce base | `cooked` | 36 | 1.3 | 7.4 | 0.2 | 1.6 | Calculated base `CALC-SUUGO-BASE` | `estimated` | **FLAG:** Differs from HTML `suugo` (`48 kcal, 1.4g fat`). Measure household suugo recipe & oil absorption. `PENDING_REVIEW` |

### 1.3 Additional Foods in `src/lib/fitplanDomain.ts` (`EXPANDED_SOMALI_FOODS`)

| Food ID | Somali Name | English Name | State | kcal | P (g) | C (g) | F (g) | Fiber (g) | Source / `sourceRefId` | Data Quality Status | Uncertainty / Review Flag |
|---|---|---|---|---:|---:|---:|---:|---:|---|---|---|
| `saliid_macsaro` | Saliid Macsaro | Sesame Oil | `raw` | 884 | 0 | 0 | 100 | 0 | USDA FDC `FDC 171015` | `reference` | Allergen: `sesame`. `PENDING_REVIEW` |
| `hilib_geel_cooked` | Hilib Geel (baruur yar) | Lean Camel Meat, cooked | `cooked` | 158 | 27.0 | 0 | 5.0 | 0 | FAO / regional meat est. `EST-CAMEL-COOKED` | `estimated` | **FLAG:** No specific FAO table/region cited. Needs local Somali sample measurement. `PENDING_REVIEW` |
| `beer_ari_cooked` | Beer Ari (karsan) | Goat/Lamb Liver, cooked | `cooked` | 175 | 25.5 | 2.5 | 6.5 | 0 | USDA FDC liver est. `EST-LIVER-GOAT` | `provisional` | **FLAG:** Provisional; no FDC ID cited. Fry oil changes kcal significantly. `PENDING_REVIEW` |
| `beer_lo_cooked` | Beer Lo’ (karsan) | Beef Liver, cooked | `cooked` | 175 | 26.5 | 3.8 | 4.7 | 0 | USDA FDC `FDC 169451` | `reference` | Frying oil must be tracked separately. `PENDING_REVIEW` |
| `beer_geel_cooked` | Beer Geel (karsan) | Camel Liver, cooked | `cooked` | 168 | 25.0 | 3.0 | 5.5 | 0 | Regional liver est. `PROV-LIVER-CAMEL` | `provisional` | **FLAG:** Provisional — local Somali lab verification pending. `PENDING_REVIEW` |
| `kalluun_tuna_cooked` | Kalluun Tuna / Yuumbi (duban) | Tuna, grilled dry heat | `cooked` | 132 | 29.0 | 0 | 1.3 | 0 | USDA FDC `FDC 173706` | `reference` | Confirm exact Indian Ocean tuna species match. `PENDING_REVIEW` |
| `kalluun_kingfish_cooked` | Kalluun Garan / Kingfish (duban) | Kingfish / Mackerel-family, grilled | `cooked` | 156 | 26.2 | 0 | 5.1 | 0 | USDA FDC `FDC 175120` | `estimated` | Seasonal coastal fat variation. `PENDING_REVIEW` |
| `kalluun_tilapia_cooked` | Kalluun Tilapia (duban) | Tilapia, cooked dry heat | `cooked` | 128 | 26.2 | 0 | 2.7 | 0 | USDA FDC `FDC 175177` | `reference` | Oil brushing tracked separately. `PENDING_REVIEW` |
| `rooti_white_commercial` | Rooti Cad oo Suuqa | Commercial White Bread | `cooked` | 265 | 9.0 | 49.0 | 3.2 | 2.7 | USDA FDC `FDC 172687` | `reference` | Local bakery sugar/oil varies. `PENDING_REVIEW` |
| `muufo_cooked` | Muufo Somali (duban, bilaa saliid) | Somali Flatbread (Muufo) | `cooked` | 245 | 6.5 | 49.5 | 2.0 | 4.1 | Calc. composite `EST-MUUFO-BAKED` | `provisional` | **FLAG:** Maize/wheat ratio & cooked yield unmeasured. `PENDING_REVIEW` |
| `sabaayad_cooked` | Sabaayad / Kimis | Somali Layered Flatbread | `cooked` | 315 | 8.1 | 48.0 | 10.0 | 2.6 | Calc. flatbread est. `EST-SABAAYAD` | `provisional` | **FLAG:** Oil per piece drives huge kcal swing. `PENDING_REVIEW` |
| `qamadi_bulgur_cooked` | Qamadi Jajaban (Bulgur) | Cracked Wheat / Bulgur, boiled | `cooked` | 83 | 3.1 | 18.6 | 0.2 | 4.5 | USDA FDC `FDC 170287` | `reference` | Distinct from cambuulo/beans. `PENDING_REVIEW` |
| `soor_maize_cooked` | Soor Galley | Somali Cornmeal Soor (water) | `cooked` | 70 | 1.6 | 15.2 | 0.4 | 1.4 | USDA FDC `FDC 170289` | `estimated` | Water ratio varies widely across households. `PENDING_REVIEW` |
| `soor_sorghum_cooked` | Soor Masaggo | Somali Sorghum Soor (water) | `cooked` | 98 | 3.1 | 21.0 | 0.9 | 2.0 | FAO-INFOODS est. `EST-SORGHUM-COOKED` | `estimated` | **FLAG:** No specific FAO table/hydration ratio cited. `PENDING_REVIEW` |
| `bariis_iskukaris_est` | Bariis Isku-karis (saliid yar) | Somali Spiced Rice (base) | `cooked` | 135 | 2.8 | 28.5 | 0.6 | 0.8 | Calc. spiced rice `EST-ISKUKARIS-BASE` | `estimated` | Restaurant versions often contain large hidden oil/ghee. `PENDING_REVIEW` |
| `baradho_karsan_cooked` | Baradho Karsan | White Potato, boiled | `cooked` | 87 | 1.9 | 20.1 | 0.1 | 1.8 | USDA FDC `FDC 170030` | `reference` | Oil/butter tracked separately. `PENDING_REVIEW` |
| `digir_cad_cowpea_cooked` | Digir Cad (Cowpeas) | Black-Eyed Peas / Cowpeas, boiled | `cooked` | 116 | 7.7 | 20.8 | 0.5 | 6.5 | USDA FDC `FDC 173757` | `reference` | **FLAG:** Same `FDC 173757` cited by `garow_chickpeas_cooked` — see Section 3! `PENDING_REVIEW` |
| `garow_chickpeas_cooked` | Garow / Xumus (Chickpeas) | Chickpeas / Garbanzo, boiled | `cooked` | 164 | 8.9 | 27.4 | 2.6 | 7.6 | USDA FDC `FDC 173757/173756` | `reference` | **CRITICAL FLAG:** Duplicate/ambiguous FDC ID (`173757` conflicts with cowpeas; `173756` also needs FDC lookup verification). `PENDING_REVIEW` |
| `yoogarti_plain` | Yoogarti Caadi ah | Plain Whole-Milk Yogurt | `cooked` | 61 | 3.5 | 4.7 | 3.3 | 0 | USDA FDC `FDC 171284` | `reference` | Unsweetened only. `PENDING_REVIEW` |
| `shaah_sade_no_sugar` | Shaah Sade / Bigays | Black Tea brewed (plain) | `cooked` | 1 | 0 | 0.3 | 0 | 0 | USDA FDC `FDC 171917` | `reference` | Milk/sugar tracked separately. `PENDING_REVIEW` |
| `qaxwo_black_no_sugar` | Qaxwo / Coffee Madow | Black Coffee brewed (plain) | `cooked` | 2 | 0.1 | 0 | 0 | 0 | USDA FDC `FDC 171890` | `reference` | Caffeine review for pregnancy/anxiety. `PENDING_REVIEW` |
| `cappuccino_unsweetened` | Cappuccino (sonkor la’aan) | Cappuccino with whole milk | `cooked` | 42 | 2.2 | 3.3 | 2.3 | 0 | Calc. espresso + milk `EST-CAPPUCCINO` | `estimated` | Café cup size/milk fat vary. `PENDING_REVIEW` |
| `moos_banana` | Moos | Banana, fresh peeled | `raw` | 89 | 1.1 | 22.8 | 0.3 | 2.6 | USDA FDC `FDC 173944` | `reference` | Medium ≈ 115–120 g. `PENDING_REVIEW` |
| `tufaax_apple` | Tufaax | Apple, fresh with skin | `raw` | 52 | 0.3 | 13.8 | 0.2 | 2.4 | USDA FDC `FDC 171688` | `reference` | Medium ≈ 150–180 g. `PENDING_REVIEW` |
| `cambe_mango` | Cambe | Mango, fresh | `raw` | 60 | 0.8 | 15.0 | 0.4 | 1.6 | USDA FDC `FDC 169910` | `reference` | Seasonal sugar variance. `PENDING_REVIEW` |
| `babaay_papaya` | Babaay | Papaya, fresh | `raw` | 43 | 0.5 | 10.8 | 0.3 | 1.7 | USDA FDC `FDC 169926` | `reference` | Low energy density. `PENDING_REVIEW` |
| `timir_dates` | Timir | Dates, pitted | `raw` | 277 | 1.8 | 75.0 | 0.2 | 6.7 | USDA FDC `FDC 168191` | `reference` | High sugar density — count/weigh pieces. `PENDING_REVIEW` |
| `laws_peanuts` | Laws / Loos | Peanuts, dry-roasted | `cooked` | 587 | 24.4 | 21.3 | 49.7 | 8.4 | USDA FDC `FDC 173806` | `reference` | Allergen: `peanuts, legumes`. `PENDING_REVIEW` |
| `buskud_plain` | Buskud Fudud | Plain Dry Biscuit | `cooked` | 435 | 6.8 | 71.0 | 13.5 | 2.2 | Commercial avg `EST-BUSKUD` | `provisional` | **FLAG:** Package label values must override estimate. `PENDING_REVIEW` |
| `avocado_raw` | Avocado | Avocado, raw flesh | `raw` | 160 | 2.0 | 8.5 | 14.7 | 6.7 | USDA FDC `FDC 171705` | `reference` | Energy-dense; weigh portions. `PENDING_REVIEW` |

### 1.4 Fermented Starter Record (`FERMENTED_STARTERS`)

| Starter ID | Dry Ingredient | Liquid Ingredient | Wheat Flour? | Accounting Rule | Uncertainty / Review Flag |
|---|---|---|---|---|---|
| `maize_water_starter` | `ground_maize_raw` | `water_zero_kcal` | `false` (strictly NO wheat) | Dry ground-maize solids counted **exactly once**; starter water adds 0 kcal. If only wet starter weight is entered without dry-maize weight, `calculateCanjeeroBatch()` flags status as `provisional_measurements_required`. | Minor CO₂/organic-acid fermentation losses are not lab-measured. Embedded HTML uses a rough `25% dry maize / 75% water` proxy (90 kcal/100g) which requires local dry-matter verification. `PENDING_REVIEW` |

### 1.5 Backward-Compatible Legacy Aliases (`SOMALI_FOOD_COMPOSITION`)
Preserved unchanged: `rooti`, `fuul`, `digir`, `bariis`, `baasto`, `hilib_ari`, `hilib_lo`, `hilib` (maps to `hilib_lo_cooked`), `digaag`, `kalluun`, `ukun`, `caano`, `boorash`, `khudaar`, `miro`, `saliid`, `suugo`.

---

## 2. Complete Recipe Audit

**Universal finding:** **ALL** 12 `MEAL_RECIPES` and **ALL** 15 `DOMAIN_RECIPES` currently have `cookedYieldMeasured: false` / `cookedWeightMeasured: false`. Totals reflect summed ingredient weights prior to cooking loss/gain.

### 2.1 `MEAL_RECIPES` (`src/lib/fitplanClinical.ts` — 12 recipes)

| Recipe ID | Slot | Status | Oil Assumption | `cookedYieldMeasured` | Notes / Audit Flag |
|---|---|---|---|---|---|
| `canjeero_whole_wheat_ukun` | `quraac` | `provisional_measurements_required` | 0g griddle; 4.5g sauce | `false` | Uses raw flour + dry maize starter eq. |
| `canjeero_white_wheat_ukun` | `quraac` | `provisional_measurements_required` | 0g griddle; 4.5g sauce | `false` | Refined flour variant (user choice). |
| `canjeero_mixed_wheat_ukun` | `quraac` | `provisional_measurements_required` | 0g griddle; 4.5g sauce | `false` | Assumes 50/50 flour split. |
| `fuul_rooti` | `quraac` | `database_based_estimate` | 9g drizzle | `false` | Plain boiled fava + oil tracked separately. |
| `boorash_caano` | `quraac` | `database_based_estimate` | 0g oil | `false` | Uses composite `miro_mixed_raw`. |
| `bariis_digaag` | `qado` | `database_based_estimate` | 7g cooking | `false` | Plain basmati + roasted breast + sauce. |
| `baasto_hilib_lo` | `qado` | `database_based_estimate` | 7g sauce | `false` | Distinct beef record (`hilib_lo_cooked`). |
| `hilib_ari_bariis` | `qado` | `database_based_estimate` | 7g cooking | `false` | Distinct goat record (`hilib_ari_cooked`). |
| `cambuulo_digir` | `casho` | `database_based_estimate` | 9g oil (no ghee/sugar) | `false` | Uses `cambuulo_cooked` estimate. |
| `misir_rooti` | `casho` | `database_based_estimate` | 6g sauce | `false` | Distinct lentil record. |
| `kalluun_digir` | `casho` | `database_based_estimate` | 7g brushing | `false` | Uses generic `kalluun_grilled_cooked`. |
| `casho_digir_miro` | `casho` | `database_based_estimate` | 5g oil | `false` | Uses composite `miro_mixed_raw`. |

### 2.2 `DOMAIN_RECIPES` (`src/lib/fitplanDomain.ts` — 15 recipes)

| Recipe ID | Slot | `dataQualityStatus` | Oil Note | `cookedWeightMeasured` | Audit Note |
|---|---|---|---|---|---|
| `canjeero_whole_wheat_ukun` | `breakfast` | `provisional` | 4.5g suugo; 0g griddle | `false` | Needs household batch yield. |
| `hilib_geel_rooti` | `breakfast` | `estimated` | 5g cooking | `false` | Depends on estimated camel meat. |
| `beer_ari_rooti` | `breakfast` | `provisional` | 5g separate | `false` | Depends on provisional goat liver. |
| `fuul_digir_cad` | `breakfast` | `reference` | 7g sesame oil | `false` | Uses `digir_cad_cowpea_cooked` (FDC ID review pending). |
| `garow_rooti` | `breakfast` | `reference` | 5g oil | `false` | Uses `garow_chickpeas_cooked` (duplicate FDC flag!). |
| `potato_chicken` | `lunch` | `reference` | 6g oil | `false` | Verified fix: potato + chicken (NOT fish/beans). |
| `qamadi_camel` | `lunch` | `estimated` | 6g suugo | `false` | Verified fix: bulgur wheat + camel meat (NOT cambuulo). |
| `soor_maize_goat` | `lunch` | `estimated` | 5g oil | `false` | Needs maize soor hydration check. |
| `soor_sorghum_milk` | `lunch` | `estimated` | 0g oil | `false` | Depends on estimated sorghum soor. |
| `federation_digaag` | `lunch` | `estimated` | 7g oil | `false` | Rice + pasta mix; suugo oil separate. |
| `iskukaris_tuna` | `lunch` | `estimated` | 7g oil | `false` | Restaurant iskukaris oil risk. |
| `muufo_maraq_beef` | `dinner` | `provisional` | 6g oil | `false` | Depends on provisional muufo. |
| `snack_moos_yoogarti` | `snack` | `reference` | 0g oil | `false` | Plain unsweetened yogurt assumed. |
| `snack_tufaax_laws` | `snack` | `reference` | 0g added oil | `false` | Peanut allergen warning active. |
| `snack_timir_caano` | `snack` | `reference` | 0g oil | `false` | High natural sugar density from dates. |

### 2.3 Embedded HTML Reference (`public/assets/aistudio/gemini-code-1796374329003_5455ff16.html`)
- `qamadi_camel` (lines 2873–2883) correctly uses `qamadi_bulgur` + `hilib_geel` (no cambuulo).
- `potato_chicken` (lines 2895–2905) correctly uses `baradho` + `digaag` (no fish/beans).
- **Cross-file drift flagged for reviewer alignment (NOT auto-changed):**
  1. `ground_maize_raw`: HTML `361 / 6.9P / 76.8C / 3.9F` vs TS `362 / 8.1P / 76.9C / 3.6F`.
  2. `suugo`: HTML `48 / 1.5P / 7.4C / 1.4F` vs TS `36 / 1.3P / 7.4C / 0.2F`.
  3. `cambuulo`: HTML `129 / 5.5P / 25.1C / 0.8F / 4.8 fiber` (cowpeas+maize) vs TS `118 / 5.6P / 22.4C / 0.9F / 5.1 fiber` (kidney beans+maize).
  4. `canjeero_*` derived cooked-per-100g rows in HTML lines 2741–2743 assume fixed piece weight `65g` (unmeasured).

---

## 3. Source Verification Report

**Note:** Offline/local audit only. Each USDA FoodData Central (FDC) ID below **must** be verified directly against the official USDA FDC database (`fdc.nal.usda.gov`) before clinical approval.

| Issue Severity | Food ID(s) | Exact Issue Found | Required Action |
|---|---|---|---|
| **HIGH** | `garow_chickpeas_cooked` vs `digir_cad_cowpea_cooked` | Both cite **`FDC 173757`** (`garow_chickpeas_cooked` says `FDC 173757/173756 (Chickpeas, boiled)` while `digir_cad_cowpea_cooked` says `FDC 173757 (Cowpeas, cooked, boiled)`). | Dietitian/engineer must look up exact FDC IDs for cooked chickpeas vs cooked cowpeas on USDA FDC and update citation cleanly. |
| **MEDIUM** | `ground_maize_raw`, `soor_sorghum_cooked`, `hilib_geel_cooked`, `kalluun_grilled_cooked` | Cite `FAO` or `FAO-INFOODS` **without** specifying exact regional table name, publication year, table code, or region (e.g., West/East Africa/INFOODS). | Specify exact FAO/INFOODS table reference (or mark clearly as provisional if unverified). |
| **MEDIUM** | `khudaar_mixed_raw`, `miro_mixed_raw` | Composite averages without individual ingredient percentages or single FDC ID. | Document assumed % ratios or prefer individual fruit/vegetable records. |
| **MEDIUM** | `beer_ari_cooked`, `beer_geel_cooked` | Marked `provisional` with placeholder IDs (`EST-LIVER-GOAT`, `PROV-LIVER-CAMEL`). | Confirm closest reference food or obtain local lab data. |
| **LOW** | HTML vs TS drift (`ground_maize_raw`, `suugo`, `cambuulo`) | Small macro discrepancies between `fitplanClinical.ts` and legacy HTML `mealDatabase`. | Align single source of truth after clinical reviewer confirms preferred reference values. |

---

## 4. Estimated & Provisional Food List

The following records are explicitly tagged `estimated` or `provisional` (NOT lab-verified):

- **Provisional (`provisional`):** `beer_ari_cooked`, `beer_geel_cooked`, `muufo_cooked`, `sabaayad_cooked`, `buskud_plain`, plus `maize_water_starter` wet-to-dry ratio in HTML.
- **Estimated (`estimated`):** `hilib_geel_cooked`, `kalluun_kingfish_cooked`, `soor_maize_cooked`, `soor_sorghum_cooked`, `bariis_iskukaris_est`, `cambuulo_cooked`, `cappuccino_unsweetened`, `suugo_tomato_onion_cooked`.

---

## 5. Required Local Measurement List (Priority Somali Foods)

Before upgrading any provisional/estimated record to verified status, measure at least 3 representative household/local market samples (raw weight, added oil/sugar, final cooked batch weight, piece count/weight, and moisture loss):

| Priority | Food / Dish | What Must Be Measured Locally |
|---|---|---|
| 1 | **Camel meat (`hilib_geel_cooked`)** | Lean vs untrimmed cuts, raw→cooked yield %, fat trim, oil absorbed during suqaar/braising. |
| 2 | **Camel liver (`beer_geel_cooked`)** | Raw→cooked yield %, oil added in pan-cooking, macronutrient lab check if feasible. |
| 3 | **Goat liver (`beer_ari_cooked`)** | Raw→cooked yield %, pan-frying oil vs boiling difference. |
| 4 | **Coastal fish: Tuna (`kalluun_tuna_cooked`), Kingfish (`kalluun_kingfish_cooked`), Tilapia (`kalluun_tilapia_cooked`)** | Edible portion % after bones/skin, seasonal fat variance, grilling vs frying oil absorption. |
| 5 | **Canjeero + Maize-Water Starter (`calculateCanjeeroBatch()`)** | Exact dry whole-wheat & white-wheat flour weights, exact dry ground-maize weight in starter, starter water weight, batter water, **0g griddle oil verification**, final cooked batch weight, piece count, individual piece weight. |
| 6 | **Muufo (`muufo_cooked`)** | Maize/wheat flour ratio, water, baking loss, average piece weight. |
| 7 | **Sabaayad / Kimis (`sabaayad_cooked`)** | Flour weight, exact oil brushed/layered per piece, final cooked weight per piece. |
| 8 | **Cambuulo (`cambuulo_cooked`)** | Exact ratio of beans (red kidney vs cowpea) to maize, dry→cooked yield, typical added sesame oil/ghee/sugar (tracked separately). |
| 9 | **Soor galley (`soor_maize_cooked`)** | Dry maize flour to boiling water ratio and final cooked density (g/cup). |
| 10 | **Soor masaggo (`soor_sorghum_cooked`)** | Dry sorghum flour to boiling water ratio and final cooked density (g/cup). |
| 11 | **Bariis iskukaris (`bariis_iskukaris_est`)** | Dry rice weight, oil/ghee added per pot, broth/spices, cooked yield — compare home vs restaurant portions. |
| 12 | **Suugo (`suugo_tomato_onion_cooked`)** | Raw tomato/onion/garlic weights, exact cooking oil added, final cooked sauce volume/weight. |
| 13 | **Local Milk (cow & camel)** | Separate `camel_milk_fresh` record needed; verify seasonal fat/kcal range vs `caano_whole_fresh`. |
| 14 | **Household & restaurant recipes** | Typical oil hidden in restaurant platters, standard cup/spoon gram weights used by Somali households. |

---

## 6. Clinical Review Checklist (`src/lib/fitplanClinical.ts`)

Every rule below is implemented deterministically in `calculateAdultMetrics()` and `sanitizeWorkoutLineForSafety()` and requires formal clinical sign-off:

| # | Area | Current Implementation in Code | Status |
|---|---|---|---|
| 1 | Adult-only eligibility | Strict DOB check, 18–105 years; blocks minors `< 18`. | `PENDING_REVIEW` |
| 2 | BMR equation | Mifflin-St Jeor (`10×W + 6.25×H − 5×A + 5/-161`). | `PENDING_REVIEW` |
| 3 | Activity multipliers | `sedentary: 1.2`, `light: 1.375`, `moderate: 1.55`, `active: 1.725`. | `PENDING_REVIEW` |
| 4 | BMI categories | `< 18.5`, `18.5–24.9`, `25–29.9`, `≥ 30` (labeled screening estimates). | `PENDING_REVIEW` |
| 5 | Calorie safety floors | General adult: male `1500 kcal`, female `1250 kcal`. Pregnancy: `max(1650, tdee + extra)`. Lactation: `max(1800, tdee + extra)`. Postpartum/C-section: `max(1650, ...)`. | `PENDING_REVIEW` |
| 6 | Protein & macros | Protein `1.45–1.85 g/kg` clamped `60–200 g`; fat `0.8–0.9 g/kg` clamped `42–115 g`; carbs from remaining kcal (min `440 kcal` floor); fiber `25–38 g`. | `PENDING_REVIEW` |
| 7 | Hydration | `33 ml/kg` (+`0.5L` breastfeeding, +`0.3L` pregnancy), clamped `1.8–4.2 L/day`. Check upper/lower safety in renal/cardiac conditions! | `PENDING_REVIEW` |
| 8 | Pregnancy (`t1/t2/t3`) | Extra kcal `0 / +340 / +450 / +150`; no automatic deficit; sets `requiresProfessionalReview = true`; filters supine/twist/high-impact exercises. | `PENDING_REVIEW` |
| 9 | Breastfeeding (`0–6 / 6+`) | Extra kcal `+330 / +250`; no automatic deficit; sets `requiresProfessionalReview = true`. | `PENDING_REVIEW` |
| 10 | Postpartum / C-section | Deficit capped (`tdee - 200`, floor `1650`); sets `requiresProfessionalReview = true`; filters core-strain/impact exercises. | `PENDING_REVIEW` |
| 11 | Medical screening (`heart_condition`, `diabetes`) | Flags `requiresProfessionalReview = true`; diabetes caps sugar limit at `20 g`; heart condition caps burn goal at `160 kcal` and duration at `30 min`. | `PENDING_REVIEW` |
| 12 | Musculoskeletal (`back_pain`, `knee_pain`) | Flags `requiresProfessionalReview = true`; regex pattern filters replace high-impact knee / spinal-load / Valsalva-risk exercises. | `PENDING_REVIEW` |
| 13 | Allergen & intolerance safety | `filterMealsForSafety()` excludes declared allergens (`wheat_gluten`, `sesame`, `egg`, `fish`, `legumes`, `milk_dairy`, `peanuts`). | `PENDING_REVIEW` |

---

## 7. Reviewer Sign-Off & Approval Fields

| Role | Reviewer Name | License / Credential | Review Date | Decision (`PENDING_REVIEW` / `APPROVED` / `CHANGES_REQUIRED`) | Signature / Notes |
|---|---|---|---|---|---|
| Registered Dietitian / Nutritionist | _(blank)_ | _(blank)_ | _(blank)_ | `PENDING_REVIEW` | |
| Medical Doctor (Internal / OB-GYN Screening) | _(blank)_ | _(blank)_ | _(blank)_ | `PENDING_REVIEW` | |
| Physiotherapist / Exercise Specialist | _(blank)_ | _(blank)_ | _(blank)_ | `PENDING_REVIEW` | |
| Local Somali Food Measurement Lead | _(blank)_ | _(blank)_ | _(blank)_ | `PENDING_REVIEW` | |
