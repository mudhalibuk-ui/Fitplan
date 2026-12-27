import 'dotenv/config';
import {
  ALLOWED_EXERCISE_POSES,
  generateExerciseVideoFromOriginalPhoto,
  generateFemaleModestStudioImage,
  generateMaleStudioImage,
  listGeneratedExerciseVideosByGender,
  type AllowedPoseKey,
  type TrainerGenderKey,
} from './exerciseVideoService';

function isBillingError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; statusCode?: number } | null)?.status ??
    (err as { status?: number; statusCode?: number } | null)?.statusCode;
  return status === 402 || /payment_required|prepayment credits are depleted|402/i.test(msg);
}

async function withRetry<T>(label: string, fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isBillingError(err)) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      const isRateLimit = /429|rate-limited|resource_exhausted/i.test(msg);
      if (attempt < maxAttempts) {
        const delayMs = isRateLimit ? 15_000 * attempt : 3000 * attempt * attempt;
        console.warn(`  [RETRY ${attempt}/${maxAttempts}] ${label}: ${msg.slice(0, 140)} (waiting ${delayMs}ms)`);
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }
  throw lastErr;
}

async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<void>,
): Promise<{ billingStopped: boolean; failed: string[] }> {
  let cursor = 0;
  let billingStopped = false;
  const failed: string[] = [];

  async function next() {
    while (cursor < items.length && !billingStopped) {
      const idx = cursor++;
      const item = items[idx];
      try {
        await worker(item, idx);
      } catch (err) {
        if (isBillingError(err)) {
          billingStopped = true;
          console.error(`\n[BILLING_STOP] HTTP 402 credits depleted while processing ${String(item)}.`);
          return;
        }
        const msg = err instanceof Error ? err.message : String(err);
        failed.push(`${String(item)}: ${msg.slice(0, 140)}`);
        console.error(`  [FAIL] ${String(item)}: ${msg.slice(0, 140)}`);
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(workers);
  return { billingStopped, failed };
}

async function main() {
  const args = process.argv.slice(2);
  const phaseArg = args.find((a) => a.startsWith('--phase='))?.split('=')[1] || 'all';
  const startIdx = Number(args.find((a) => a.startsWith('--start='))?.split('=')[1] || '0');
  const limit = Number(args.find((a) => a.startsWith('--limit='))?.split('=')[1] || '60');
  const concurrencyArg = Number(args.find((a) => a.startsWith('--concurrency='))?.split('=')[1] || '0');
  const durationArg = (args.find((a) => a.startsWith('--duration='))?.split('=')[1] || '4s') as '3s' | '4s' | '5s';
  const resolutionArg = (args.find((a) => a.startsWith('--resolution='))?.split('=')[1] || '360p') as '360p' | '720p';

  const poses: AllowedPoseKey[] = ALLOWED_EXERCISE_POSES.slice(startIdx, startIdx + limit);

  console.log(`=== FitPlan 120-Video Generator | phase=${phaseArg} | slice=${startIdx}..${startIdx + poses.length} | ${durationArg} ${resolutionArg} ===`);

  if (phaseArg === 'male-images' || phaseArg === 'all') {
    console.log('\n--- Phase 1: Male 3D Anatomical Studio Images ---');
    let done = 0;
    const res = await runPool(poses, concurrencyArg || 6, async (pose) => {
      const r = await withRetry(`male-img:${pose}`, () => generateMaleStudioImage(pose));
      done++;
      console.log(`  [${done}/${poses.length}] male-img ${pose} ${r.cached ? 'CACHED' : 'CREATED'} (${Math.round(r.sizeBytes / 1024)}KB)`);
    });
    if (res.billingStopped) process.exit(2);
    if (res.failed.length) console.warn('Male image failures:', res.failed.length);
  }

  if (phaseArg === 'female-images' || phaseArg === 'all') {
    console.log('\n--- Phase 2: Modest Hijabi Female 3D Anatomical Studio Images ---');
    let done = 0;
    const res = await runPool(poses, concurrencyArg || 6, async (pose) => {
      const r = await withRetry(`female-img:${pose}`, () => generateFemaleModestStudioImage(pose));
      done++;
      console.log(`  [${done}/${poses.length}] female-img ${pose} ${r.cached ? 'CACHED' : 'CREATED'} (${Math.round(r.sizeBytes / 1024)}KB)`);
    });
    if (res.billingStopped) process.exit(2);
    if (res.failed.length) console.warn('Female image failures:', res.failed.length);
  }

  const runVideoPhase = async (gender: TrainerGenderKey) => {
    console.log(`\n--- Video Phase (${gender.toUpperCase()}) [${durationArg} ${resolutionArg}] ---`);
    let done = 0;
    const res = await runPool(poses, concurrencyArg || 4, async (pose) => {
      const r = await withRetry(`video:${gender}:${pose}`, () =>
        generateExerciseVideoFromOriginalPhoto(pose, {
          gender,
          duration: durationArg,
          resolution: resolutionArg,
        }),
      );
      done++;
      console.log(
        `  [${done}/${poses.length}] video ${gender}/${pose} ${r.cached ? 'CACHED' : 'GENERATED'} (${(r.sizeBytes / (1024 * 1024)).toFixed(2)}MB)`,
      );
    });
    if (res.billingStopped) process.exit(2);
    if (res.failed.length) console.warn(`${gender} video failures:`, res.failed);
  };

  if (phaseArg === 'videos-rag' || phaseArg === 'all') {
    await runVideoPhase('rag');
  }
  if (phaseArg === 'videos-dumar' || phaseArg === 'all') {
    await runVideoPhase('dumar');
  }

  const status = listGeneratedExerciseVideosByGender();
  console.log('\n=== CURRENT COUNTS ===', JSON.stringify(status.counts));
}

main().catch((err) => {
  console.error('Fatal generator error:', err);
  process.exit(1);
});
