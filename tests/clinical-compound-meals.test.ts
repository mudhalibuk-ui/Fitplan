import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  VERIFIED_CLINICAL_FOODS,
  getClinicalFoodHealthAdvisory,
  getClinicalMealAdvisoriesForSelection,
  getClinicalSweetenerAndOilRule,
  getFoodsForSlotAndCategory,
  getRecommendedCompoundDefaults,
  getVerifiedFoodById,
  normalizeSomaliCulinaryPair,
  solveClinicalCompoundMeal,
  solvedCompoundToSyncedMealEntry,
} from '../src/lib/clinicalCompoundMeals';

describe('Clinical Compound Meals — Verified Excel Database & Rules', () => {
  it('matches exact verified Excel nutrition values and excludes unverified Caano gisac', () => {
    const dooro = getVerifiedFoodById('prot_dooro');
    assert.ok(dooro);
    assert.equal(dooro.kcalPerBase, 165);
    assert.equal(dooro.proteinPerBase, 31);
    assert.equal(dooro.carbsPerBase, 0);
    assert.equal(dooro.fatPerBase, 3.6);

    const bariis = getVerifiedFoodById('carb_bariis');
    assert.equal(bariis?.kcalPerBase, 130);
    assert.equal(bariis?.proteinPerBase, 2.7);
    assert.equal(bariis?.carbsPerBase, 28.2);
    assert.equal(bariis?.fatPerBase, 0.3);

    const canjeeroQamadi = getVerifiedFoodById('carb_canjeero_qamadi');
    assert.equal(canjeeroQamadi?.kcalPerBase, 230);
    assert.equal(canjeeroQamadi?.proteinPerBase, 7);
    assert.equal(canjeeroQamadi?.carbsPerBase, 44);
    assert.equal(canjeeroQamadi?.fatPerBase, 2.5);

    const avocado = getVerifiedFoodById('fat_avocado');
    assert.equal(avocado?.kcalPerBase, 160);
    assert.equal(avocado?.fatPerBase, 14.7);

    const sisin = getVerifiedFoodById('fat_sisin');
    assert.equal(sisin?.kcalPerBase, 573);
    assert.equal(sisin?.proteinPerBase, 17.7);
    assert.equal(sisin?.fatPerBase, 49.7);

    const caanoGeel = getVerifiedFoodById('drink_caano_geel');
    assert.equal(caanoGeel?.kcalPerBase, 60);
    assert.equal(caanoGeel?.proteinPerBase, 3.1);

    const moos = getVerifiedFoodById('prod_moos');
    assert.equal(moos?.unitType, 'piece');
    assert.equal(moos?.kcalPerBase, 105);
    assert.equal(moos?.carbsPerBase, 27);

    // Liin-bambeelmo belongs under drinks as juice, NEVER as plate produce
    const grapefruitDrink = getVerifiedFoodById('drink_casiir_bambeelmo');
    assert.equal(grapefruitDrink?.category, 'drink');
    assert.equal(getVerifiedFoodById('prod_liin_bambeelmo'), undefined);

    // Unverified Caano gisac must never be in the database
    const hasGisac = VERIFIED_CLINICAL_FOODS.some((f) => f.nameSo.toLowerCase().includes('gisac'));
    assert.equal(hasGisac, false);

    // Exactly one controlled cooking oil option (Olive / regular oil controlled)
    const oilItems = VERIFIED_CLINICAL_FOODS.filter(
      (f) => f.category === 'fat' && f.id.includes('oil'),
    );
    assert.equal(oilItems.length, 1);
    assert.equal(oilItems[0].id, 'fat_oil_controlled');
  });

  it('enforces authentic Somali culinary pairings (Canjeero + Ukun la dubay + Moos/Liin/Basbaas across all 3 meals, Oats stays sweet)', () => {
    const pairedCanjeero = normalizeSomaliCulinaryPair(
      'breakfast',
      'carb_canjeero_qamadi',
      'prot_ukun_karsan',
      'prod_liin_bambeelmo',
    );
    assert.equal(pairedCanjeero.proteinId, 'prot_ukun_dubay');
    assert.equal(pairedCanjeero.produceId, 'prod_moos_liin_basbaas');

    // Oats stays sweet (Moos without chili)
    const pairedOats = normalizeSomaliCulinaryPair(
      'breakfast',
      'carb_oats',
      'prot_ukun_karsan',
      'prod_moos_liin_basbaas',
    );
    assert.equal(pairedOats.produceId, 'prod_moos');

    // Moos + Jeex liin dhanaan + Basbaas available across all 3 daily meals
    const trio = getVerifiedFoodById('prod_moos_liin_basbaas');
    assert.ok(trio);
    assert.deepEqual(trio.slots, ['breakfast', 'lunch', 'dinner']);
    assert.equal(trio.kcalPerBase, 113);

    const defaultsLoss = getRecommendedCompoundDefaults('breakfast', 'loss');
    assert.equal(defaultsLoss.carbId, 'carb_canjeero_qamadi');
    assert.equal(defaultsLoss.proteinId, 'prot_ukun_dubay');
    assert.equal(defaultsLoss.produceId, 'prod_moos_liin_basbaas');
  });

  it('prescribes strict goal-based sugar, natural honey, and single cooking oil caps', () => {
    const lossRule = getClinicalSweetenerAndOilRule('loss');
    assert.equal(lossRule.sugarTeaspoonsPerCup, 0);
    assert.equal(lossRule.oilCapMlPerMeal, 5);
    assert.equal(lossRule.honeyGramsRecommended, 5);

    const maintenanceRule = getClinicalSweetenerAndOilRule('fitness');
    assert.equal(maintenanceRule.sugarTeaspoonsPerCup, 1);
    assert.equal(maintenanceRule.oilCapMlPerMeal, 10);
    assert.equal(maintenanceRule.honeyGramsRecommended, 7);

    const gainRule = getClinicalSweetenerAndOilRule('gain');
    assert.equal(gainRule.sugarTeaspoonsPerCup, 1.5);
    assert.equal(gainRule.oilCapMlPerMeal, 15);
    assert.equal(gainRule.honeyGramsRecommended, 15);

    const pregnantRule = getClinicalSweetenerAndOilRule('fitness', true, false);
    assert.equal(pregnantRule.sugarTeaspoonsPerCup, 0.5);
    assert.equal(pregnantRule.oilCapMlPerMeal, 10);
    assert.equal(pregnantRule.honeyGramsRecommended, 7);
  });

  it('offers Mass-Gain Protein Shakes for gainers and hides them for fat-loss goals', () => {
    const gainBreakfastDrinks = getFoodsForSlotAndCategory('breakfast', 'drink', { goal: 'gain' });
    const gainShakes = gainBreakfastDrinks.filter((d) => d.isGainShake);
    assert.equal(gainShakes.length, 3);

    for (const shake of gainShakes) {
      assert.ok((shake.compositeIngredients?.length ?? 0) >= 4);
      const sumKcal = shake.compositeIngredients!.reduce((acc, i) => acc + i.kcal, 0);
      const sumP = shake.compositeIngredients!.reduce((acc, i) => acc + i.proteinG, 0);
      assert.ok(sumKcal > 550);
      assert.ok(sumP > 15);
    }

    const lossBreakfastDrinks = getFoodsForSlotAndCategory('breakfast', 'drink', { goal: 'loss' });
    assert.equal(lossBreakfastDrinks.some((d) => d.isGainShake), false);

    const gainDefaults = getRecommendedCompoundDefaults('breakfast', 'gain');
    assert.equal(gainDefaults.drinkId, 'drink_shake_mass_oats');
  });

  it('solves a fat-loss breakfast with clear oil instruction, purposeful honey usage, and never mentions sugar on plain water', () => {
    const solved = solveClinicalCompoundMeal({
      slot: 'breakfast',
      carbId: 'carb_canjeero_qamadi',
      proteinId: 'prot_ukun_dubay',
      fatId: 'fat_oil_controlled',
      produceId: 'prod_moos',
      drinkId: 'drink_shaah',
      includeHoney: true,
      drinkSweetenerMode: 'unsweetened',
      targetKcal: 460,
      targetProteinG: 34,
      targetFatG: 11,
      goal: 'loss',
    });

    assert.equal(solved.hasGainShake, false);
    assert.ok(solved.addedOilMl <= 5);
    assert.equal(solved.honeyGrams, 5);
    assert.ok(solved.drinkSugarInstructionSo.toLowerCase().includes('sonkor la’aan'));
    assert.ok(solved.breakdownLinesSo.some((l) => l.startsWith('Saliidda karinta:')));
    assert.equal(solved.breakdownLinesSo.some((l) => l.startsWith('Dufan:')), false);
    assert.ok(solved.breakdownLinesSo.some((l) => l.includes('ku qas shaahaaga')));

    // Plain water must NEVER mention "sonkor"
    const lunchWater = solveClinicalCompoundMeal({
      slot: 'lunch',
      carbId: 'carb_bariis',
      proteinId: 'prot_dooro',
      fatId: 'fat_oil_controlled',
      produceId: 'prod_saladh_liin',
      drinkId: 'drink_biyo',
      includeHoney: false,
      targetKcal: 600,
      targetProteinG: 40,
      targetFatG: 14,
      goal: 'loss',
    });
    const waterLine = lunchWater.breakdownLinesSo.find((l) => l.includes('Biyo'));
    assert.ok(waterLine);
    assert.equal(waterLine!.toLowerCase().includes('sonkor'), false);
  });

  it('solves a mass-gain breakfast with high-protein shake and calorie-dense plate', () => {
    const solved = solveClinicalCompoundMeal({
      slot: 'breakfast',
      carbId: 'carb_oats',
      proteinId: 'prot_ukun_dubay',
      fatId: 'fat_avocado',
      produceId: 'prod_moos',
      drinkId: 'drink_shake_mass_oats',
      includeHoney: false,
      drinkSweetenerMode: 'goal_honey',
      targetKcal: 1050,
      targetProteinG: 48,
      targetFatG: 30,
      goal: 'gain',
    });

    assert.equal(solved.hasGainShake, true);
    assert.ok(solved.kcalApprox >= 800);
    assert.ok(solved.pGrams >= 35);
    assert.ok(solved.clinicalNotesSo.some((n) => n.includes('Mass-Gain Shake')));
  });

  it('enforces pregnancy liver safety by filtering Beer and swapping to Dooro if passed directly', () => {
    const pregnantProteins = getFoodsForSlotAndCategory('breakfast', 'protein', {
      goal: 'fitness',
      isPregnant: true,
    });
    assert.equal(pregnantProteins.some((p) => p.isLiver), false);

    const solved = solveClinicalCompoundMeal({
      slot: 'breakfast',
      carbId: 'carb_rooti_qamadi',
      proteinId: 'prot_beer_geel',
      fatId: 'fat_oil_controlled',
      produceId: 'prod_moos',
      drinkId: 'drink_caano_geel',
      includeHoney: true,
      drinkSweetenerMode: 'unsweetened',
      targetKcal: 550,
      targetProteinG: 32,
      targetFatG: 16,
      goal: 'fitness',
      isPregnant: true,
    });

    assert.equal(solved.lines.some((l) => l.foodId === 'prot_beer_geel'), false);
    assert.equal(solved.lines.some((l) => l.foodId === 'prot_dooro'), true);
    assert.ok(solved.clinicalNotesSo.some((n) => n.includes('Badbaadada Uurka')));
  });

  it('converts a solved clinical plate into a SyncedMealEntry for dynamic Customer App swaps', () => {
    const solved = solveClinicalCompoundMeal({
      slot: 'lunch',
      carbId: 'carb_bariis',
      proteinId: 'prot_dooro',
      fatId: 'fat_oil_controlled',
      produceId: 'prod_saladh_mix',
      drinkId: 'drink_biyo',
      includeHoney: false,
      drinkSweetenerMode: 'unsweetened',
      targetKcal: 620,
      targetProteinG: 42,
      targetFatG: 14,
      goal: 'fitness',
    });

    const entry = solvedCompoundToSyncedMealEntry(solved, 1);
    assert.equal(entry.slot, 'lunch');
    assert.equal(entry.plateType, 'clinical_compound_5_part');
    assert.equal(entry.dataQualityStatus, 'reference');
    assert.equal(entry.kcalApprox, solved.kcalApprox);
    assert.equal(entry.pGrams, solved.pGrams);
    assert.deepEqual(entry.breakdownLines, solved.breakdownLinesSo);
    assert.ok(entry.ingredientRows.length >= 4);
  });

  it('returns clear medical health advisories (limited & not_allowed) and supports includeRestricted for transparent UI locking', () => {
    // 1. Liver during pregnancy -> not_allowed (0/wk) with Vitamin A fetal warning
    const pregLiver = getClinicalFoodHealthAdvisory('prot_beer_geel', {
      goal: 'fitness',
      isPregnant: true,
      slot: 'breakfast',
    });
    assert.ok(pregLiver);
    assert.equal(pregLiver.status, 'not_allowed');
    assert.equal(pregLiver.maxPerWeek, 0);
    assert.ok(pregLiver.reasonSo.includes('Vitamin A'));

    // 2. Liver for non-pregnant adults -> limited max 2/wk
    const adultLiver = getClinicalFoodHealthAdvisory('prot_beer_geel', {
      goal: 'fitness',
      isPregnant: false,
      slot: 'breakfast',
    });
    assert.ok(adultLiver);
    assert.equal(adultLiver.status, 'limited');
    assert.equal(adultLiver.maxPerWeek, 2);

    // 3. Red meat -> limited max 3/wk
    const redMeat = getClinicalFoodHealthAdvisory('prot_hilib_lo', {
      goal: 'fitness',
      slot: 'lunch',
    });
    assert.ok(redMeat);
    assert.equal(redMeat.status, 'limited');
    assert.equal(redMeat.maxPerWeek, 3);

    // 4. White flour on fat loss -> limited max 2/wk
    const whiteBreadCut = getClinicalFoodHealthAdvisory('carb_rooti_bur', {
      goal: 'loss',
      slot: 'breakfast',
    });
    assert.ok(whiteBreadCut);
    assert.equal(whiteBreadCut.status, 'limited');
    assert.equal(whiteBreadCut.maxPerWeek, 2);

    // 5. Mass-gain protein shakes on fat loss -> not_allowed
    const shakeCut = getClinicalFoodHealthAdvisory('drink_shake_mass_oats', {
      goal: 'loss',
      slot: 'breakfast',
    });
    assert.ok(shakeCut);
    assert.equal(shakeCut.status, 'not_allowed');
    assert.equal(shakeCut.maxPerWeek, 0);

    // 6. Whole-grain + lean chicken -> daily safe (returns null)
    const chicken = getClinicalFoodHealthAdvisory('prot_dooro', { goal: 'loss', slot: 'lunch' });
    assert.equal(chicken, null);

    // 7. Batch selection helper filters out daily foods and deduplicates
    const batch = getClinicalMealAdvisoriesForSelection(
      ['carb_rooti_bur', 'prot_dooro', 'prot_beer_ari', 'prot_hilib_lo', 'prot_beer_ari'],
      { goal: 'loss', slot: 'breakfast' },
    );
    assert.equal(batch.length, 3);

    // 8. includeRestricted: true exposes blocked foods transparently so UI can render them locked with reasons
    const pregWithLocked = getFoodsForSlotAndCategory('breakfast', 'protein', {
      goal: 'fitness',
      isPregnant: true,
      includeRestricted: true,
    });
    assert.equal(pregWithLocked.some((p) => p.isLiver), true);

    const cutDrinksWithLocked = getFoodsForSlotAndCategory('breakfast', 'drink', {
      goal: 'loss',
      includeRestricted: true,
    });
    assert.equal(cutDrinksWithLocked.some((d) => d.isGainShake), true);
  });
});
