<script setup>
import { ref, watch, onUnmounted, nextTick } from "vue";
import { addCoin } from "@/scripts/actions.js";
import { addToCart } from "@/scripts/basket.js";
import { addExp } from "@/scripts/level.js";
import { APP_VERSION } from "@/scripts/imageVersion.js";

const HEALTH_SERUM_CHANCE = 0.005; // 0.5%
const BURGER_CHANCE = 0.02;       // 2%
const POOP_CHANCE = 0.22;          // 22% шанс вместо монеты
const POOP_MIN_SCORE = 25;         // Какашки появляются только при score >= 25
const BEST_SCORE_STORAGE_KEY = "tap_game_best_score";

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  missLimit: {
    type: Number,
    default: 3,
  },
  targetLifetimeMs: {
    type: Number,
    default: 1600,
  },
  minTargetLifetimeMs: {
    type: Number,
    default: 650,
  },
  spawnDelayMs: {
    type: Number,
    default: 650,
  },
  minSpawnDelayMs: {
    type: Number,
    default: 220,
  },
  speedStepPerHit: {
    type: Number,
    default: 45,
  },
  coinImg: {
    type: String,
    default: "/gamePlay/coin.webp",
  },
  healthSerumImg: {
    type: String,
    default: "/Laboratory/serums/health_serum.webp",
  },
  burgerImg: {
    type: String,
    default: "/food/burger.webp",
  },
  poopImg: {
    type: String,
    default: "/gamePlay/poop.webp",
  },
  avoidEl: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits([
  "update:modelValue",
  "score-change",
  "target-focus",
]);

const COIN_REWARDS = [
  { amount: 5, weight: 75 },
  { amount: 50, weight: 18 },
  { amount: 100, weight: 7 },
];

function loadBestScore() {
  try {
    const saved = Number(localStorage.getItem(BEST_SCORE_STORAGE_KEY));
    return Number.isFinite(saved) && saved > 0 ? Math.floor(saved) : 0;
  } catch (e) {
    return 0;
  }
}

function saveBestScore(value) {
  try {
    localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(value));
  } catch (e) {}
}

function pickWeightedAmount(pool) {
  const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const item of pool) {
    roll -= item.weight;
    if (roll <= 0) return item.amount;
  }
  return pool[0].amount;
}

const gameLayerRef = ref(null);
const misses = ref(0);
const score = ref(0);
const bestScore = ref(loadBestScore());
const activeTarget = ref(null); // { id, kind: 'coin' | 'health_serum' | 'burger' | 'poop', amount, label, x, y }
const flashColor = ref(null); // 'green' | 'red' | null

// Максимум по одному разу за один запуск игры
const droppedHealthSerumThisRun = ref(false);
const droppedBurgerThisRun = ref(false);
let endExpGranted = false;

let lifetimeTimer = null;
let spawnTimer = null;
let flashTimer = null;
let seq = 0;

function resetRunState() {
  misses.value = 0;
  score.value = 0;
  droppedHealthSerumThisRun.value = false;
  droppedBurgerThisRun.value = false;
  endExpGranted = false;
}

function triggerFlash(color, durationMs = 220) {
  if (flashTimer) {
    clearTimeout(flashTimer);
    flashTimer = null;
  }
  flashColor.value = null;
  requestAnimationFrame(() => {
    flashColor.value = color;
    flashTimer = setTimeout(() => {
      flashColor.value = null;
      flashTimer = null;
    }, durationMs);
  });
}

function getCurrentTargetLifetime() {
  const reduced = props.targetLifetimeMs - score.value * props.speedStepPerHit;
  return Math.max(props.minTargetLifetimeMs, reduced);
}

function getCurrentSpawnDelay() {
  const reduced = props.spawnDelayMs - score.value * Math.round(props.speedStepPerHit * 0.45);
  return Math.max(props.minSpawnDelayMs, reduced);
}

function clearTimers() {
  if (lifetimeTimer) {
    clearTimeout(lifetimeTimer);
    lifetimeTimer = null;
  }
  if (spawnTimer) {
    clearTimeout(spawnTimer);
    spawnTimer = null;
  }
}

function clearFocus() {
  activeTarget.value = null;
  emit("target-focus", { x: null, y: null, active: false });
}

function grantEndExpIfNeeded() {
  if (endExpGranted) return;
  endExpGranted = true;
  const expReward = score.value * 2;
  if (expReward > 0) {
    addExp(expReward);
  }
}

function closeGame() {
  clearTimers();
  clearFocus();
  grantEndExpIfNeeded();
  resetRunState();
  emit("update:modelValue", false);
}

function scheduleNextSpawn() {
  if (spawnTimer) {
    clearTimeout(spawnTimer);
    spawnTimer = null;
  }
  spawnTimer = setTimeout(() => {
    spawnTimer = null;
    if (props.modelValue) {
      spawnTarget();
    }
  }, getCurrentSpawnDelay());
}

function registerMiss() {
  if (!props.modelValue) return;

  if (lifetimeTimer) {
    clearTimeout(lifetimeTimer);
    lifetimeTimer = null;
  }
  clearFocus();

  misses.value += 1;
  triggerFlash("red", misses.value >= props.missLimit ? 300 : 220);

  if (misses.value >= props.missLimit) {
    closeGame();
    return;
  }

  scheduleNextSpawn();
}

function handleTargetExpired() {
  if (!props.modelValue || !activeTarget.value) return;

  const expiredKind = activeTarget.value.kind;
  lifetimeTimer = null;
  clearFocus();

  if (expiredKind === "poop") {
    scheduleNextSpawn();
    return;
  }

  registerMiss();
}

function isOverAvoidElement(x, y, canvasEl) {
  const targetEl = props.avoidEl?.value || props.avoidEl;
  if (!targetEl || !canvasEl) return false;

  const canvasRect = canvasEl.getBoundingClientRect();
  const btnRect = targetEl.getBoundingClientRect();
  if (!canvasRect.width || !canvasRect.height) return false;

  const scaleX = 300 / canvasRect.width;
  const scaleY = 270 / canvasRect.height;
  const pad = 36;

  const left = (btnRect.left - canvasRect.left) * scaleX - pad;
  const right = (btnRect.right - canvasRect.left) * scaleX + pad;
  const top = (btnRect.top - canvasRect.top) * scaleY - pad;
  const bottom = (btnRect.bottom - canvasRect.top) * scaleY + pad;

  return x >= left && x <= right && y >= top && y <= bottom;
}

function pickTargetReward() {
  const roll = Math.random();

  if (!droppedHealthSerumThisRun.value && roll < HEALTH_SERUM_CHANCE) {
    return { kind: "health_serum", amount: 1, label: "HP" };
  }

  if (
      !droppedBurgerThisRun.value &&
      roll >= HEALTH_SERUM_CHANCE &&
      roll < HEALTH_SERUM_CHANCE + BURGER_CHANCE
  ) {
    return { kind: "burger", amount: 1, label: "🍔" };
  }

  if (score.value >= POOP_MIN_SCORE && Math.random() < POOP_CHANCE) {
    return { kind: "poop", amount: 0, label: "💩" };
  }

  return {
    kind: "coin",
    amount: pickWeightedAmount(COIN_REWARDS),
    label: null,
  };
}

function spawnTarget() {
  if (!props.modelValue) return;

  const minX = 28;
  const maxX = 272;
  const minY = 44;
  const maxY = 230;
  const canvasEl = gameLayerRef.value?.parentElement || null;

  let x = 28;
  let y = 44;

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidateX = Math.floor(minX + Math.random() * (maxX - minX));
    const candidateY = Math.floor(minY + Math.random() * (maxY - minY));
    if (!isOverAvoidElement(candidateX, candidateY, canvasEl)) {
      x = candidateX;
      y = candidateY;
      break;
    }
  }

  const reward = pickTargetReward();

  seq += 1;
  activeTarget.value = {
    id: seq,
    kind: reward.kind,
    amount: reward.amount,
    label: reward.label,
    x,
    y,
  };
  emit("target-focus", { x, y, active: true });

  lifetimeTimer = setTimeout(() => {
    handleTargetExpired();
  }, getCurrentTargetLifetime());
}

function grantTargetReward(target) {
  if (target.kind === "coin") {
    addCoin(target.amount, target.x, target.y);
    return;
  }

  if (target.kind === "health_serum") {
    droppedHealthSerumThisRun.value = true;
    addToCart("health_serum");
    return;
  }

  if (target.kind === "burger") {
    droppedBurgerThisRun.value = true;
    addToCart("burger");
  }
}

function handleHit() {
  if (!props.modelValue || !activeTarget.value) return;

  if (activeTarget.value.kind === "poop") {
    registerMiss();
    return;
  }

  if (lifetimeTimer) {
    clearTimeout(lifetimeTimer);
    lifetimeTimer = null;
  }

  const hitTarget = { ...activeTarget.value };
  clearFocus();

  score.value += 1;
  if (score.value > bestScore.value) {
    bestScore.value = score.value;
    saveBestScore(bestScore.value);
  }

  emit("score-change", score.value);
  triggerFlash("green", 200);

  grantTargetReward(hitTarget);
  scheduleNextSpawn();
}

async function startNewRun() {
  clearTimers();
  clearFocus();
  resetRunState();
  await nextTick();
  if (!props.modelValue) return;
  spawnTarget();
}

watch(
    () => props.modelValue,
    (open) => {
      if (open) {
        startNewRun();
      } else {
        clearTimers();
        clearFocus();
        grantEndExpIfNeeded();
        resetRunState();
      }
    },
    { immediate: true }
);

onUnmounted(() => {
  clearTimers();
  clearFocus();
  if (flashTimer) clearTimeout(flashTimer);
});
</script>

<template>
  <!-- Мгновенная вспышка экрана: зелёная при попадании, красная при промахе -->
  <div
      v-if="flashColor"
      class="absolute inset-0 z-30 pointer-events-none transition-opacity duration-150"
      :class="flashColor === 'green' ? 'bg-emerald-500/45' : 'bg-red-600/45'"
  />

  <div
      ref="gameLayerRef"
      v-if="modelValue"
      @pointerdown.stop
      class="absolute inset-0 z-20 pointer-events-auto select-none touch-none"
  >
    <div
        @pointerdown.stop
        class="absolute top-0 left-2.5 right-2.5 flex items-center justify-between gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-xs border border-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.35)] text-white text-[10px] font-bold tracking-wide whitespace-nowrap overflow-hidden"
    >
      <div class="flex items-center gap-1.5 whitespace-nowrap shrink-0 min-w-0">
        <div class="flex items-center gap-1 whitespace-nowrap shrink-0">
          <span class="text-white/75 font-semibold whitespace-nowrap">{{ $t('tap_game.score') }}</span>
          <span class="text-amber-300 font-extrabold tabular-nums whitespace-nowrap">{{ score }}</span>
        </div>

        <span class="text-amber-200/85 text-[9.5px] font-bold tabular-nums whitespace-nowrap shrink-0">
          ({{ $t('tap_game.highscore') }} {{ bestScore }})
        </span>
      </div>

      <div class="h-3 w-px bg-white/15 shrink-0"></div>

      <div class="flex items-center gap-1 whitespace-nowrap shrink-0">
        <span class="text-white/75 font-semibold whitespace-nowrap">{{ $t('tap_game.misses') }}</span>
        <span
            class="px-1.5 py-0.5 rounded-md font-extrabold tabular-nums whitespace-nowrap shrink-0 transition-colors"
            :class="misses > 0
            ? 'bg-red-500/25 text-red-300 border border-red-400/30'
            : 'bg-white/10 text-white/90'"
        >
          {{ misses }} / {{ missLimit }}
        </span>
      </div>
    </div>

    <button
        v-if="activeTarget"
        :key="activeTarget.id"
        type="button"
        @pointerdown.stop.prevent="handleHit"
        :style="{ left: `${activeTarget.x}px`, top: `${activeTarget.y}px` }"
        class="-translate-x-1/2 -translate-y-1/2 absolute w-11 h-11 rounded-full flex items-center justify-center shadow-lg cursor-pointer active:scale-90 transition-transform"
        :class="
        activeTarget.kind === 'coin'
          ? 'bg-amber-400/95 border-2 border-yellow-100 text-amber-950 font-extrabold text-xs'
          : activeTarget.kind === 'health_serum'
            ? 'bg-emerald-500/95 border-2 border-emerald-100 text-white font-extrabold text-[10px]'
            : activeTarget.kind === 'poop'
              ? 'bg-amber-950/90 border-2 border-amber-700/80 text-white font-extrabold text-xs'
              : 'bg-orange-400/95 border-2 border-amber-100 text-amber-950 font-extrabold text-xs'
      "
    >
      <template v-if="activeTarget.kind === 'coin' && coinImg">
        <span>{{ activeTarget.amount }}</span>
        <img
            :src="`${coinImg}?v=${APP_VERSION}`"
            alt="Coin"
            class="w-4 h-4 object-contain pointer-events-none"
        />
      </template>

      <img
          v-else-if="activeTarget.kind === 'health_serum' && healthSerumImg"
          :src="`${healthSerumImg}?v=${APP_VERSION}`"
          alt="Health Serum"
          class="w-7 h-7 object-contain pointer-events-none"
      />
      <img
          v-else-if="activeTarget.kind === 'burger' && burgerImg"
          :src="`${burgerImg}?v=${APP_VERSION}`"
          alt="Burger"
          class="w-7 h-7 object-contain pointer-events-none"
      />
      <img
          v-else-if="activeTarget.kind === 'poop' && poopImg"
          :src="`${poopImg}?v=${APP_VERSION}`"
          alt="Poop"
          class="w-7 h-7 object-contain pointer-events-none"
      />
      <span v-else>
        {{ activeTarget.kind === 'coin' ? `+${activeTarget.amount}` : activeTarget.label }}
      </span>
    </button>
  </div>
</template>

