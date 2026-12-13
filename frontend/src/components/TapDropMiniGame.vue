<script setup>
import { ref, watch, onUnmounted } from "vue";
import { addCoin } from "@/scripts/actions.js";
import { addExp } from "@/scripts/level.js";
import { APP_VERSION } from "@/scripts/imageVersion.js";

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
    default: "",
  },
  expImg: {
    type: String,
    default: "",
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

const EXP_REWARDS = [
  { amount: 2, weight: 75 },
  { amount: 10, weight: 18 },
  { amount: 30, weight: 7 },
];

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
const activeTarget = ref(null); // { id, kind: 'coin' | 'exp', amount, x, y }
const isRedFlash = ref(false);

let lifetimeTimer = null;
let spawnTimer = null;
let flashTimer = null;
let seq = 0;

function triggerRedFlash() {
  if (flashTimer) {
    clearTimeout(flashTimer);
    flashTimer = null;
  }
  isRedFlash.value = false;
  requestAnimationFrame(() => {
    isRedFlash.value = true;
    flashTimer = setTimeout(() => {
      isRedFlash.value = false;
      flashTimer = null;
    }, 300);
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

function closeGame({ lost = false } = {}) {
  clearTimers();
  clearFocus();
  misses.value = 0;
  score.value = 0;
  if (lost) {
    triggerRedFlash();
  }
  emit("update:modelValue", false);
}

function registerMiss() {
  if (!props.modelValue) return;

  clearTimeout(lifetimeTimer);
  lifetimeTimer = null;
  clearFocus();

  misses.value += 1;

  if (misses.value >= props.missLimit) {
    closeGame({ lost: true });
    return;
  }

  spawnTimer = setTimeout(() => {
    if (props.modelValue) {
      spawnTarget();
    }
  }, getCurrentSpawnDelay());
}

function isOverAvoidElement(x, y, canvasEl) {
  const targetEl = props.avoidEl?.value || props.avoidEl;
  if (!targetEl || !canvasEl) return false;

  const canvasRect = canvasEl.getBoundingClientRect();
  const btnRect = targetEl.getBoundingClientRect();

  const scaleX = canvasRect.width ? 300 / canvasRect.width : 1;
  const scaleY = canvasRect.height ? 270 / canvasRect.height : 1;

  const left = (btnRect.left - canvasRect.left) * scaleX - 26;
  const right = (btnRect.right - canvasRect.left) * scaleX + 26;
  const top = (btnRect.top - canvasRect.top) * scaleY - 26;
  const bottom = (btnRect.bottom - canvasRect.top) * scaleY + 26;

  return x >= left && x <= right && y >= top && y <= bottom;
}

function spawnTarget() {
  if (!props.modelValue) return;

  const minX = 28;
  const maxX = 272;
  const minY = 42;
  const maxY = 230;
  const canvasEl = gameLayerRef.value?.parentElement || null;

  let x = 28;
  let y = 42;

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidateX = Math.floor(minX + Math.random() * (maxX - minX));
    const candidateY = Math.floor(minY + Math.random() * (maxY - minY));
    if (!isOverAvoidElement(candidateX, candidateY, canvasEl)) {
      x = candidateX;
      y = candidateY;
      break;
    }
  }

  const kind = Math.random() < 0.5 ? "coin" : "exp";
  const amount = kind === "coin"
      ? pickWeightedAmount(COIN_REWARDS)
      : pickWeightedAmount(EXP_REWARDS);

  seq += 1;
  activeTarget.value = { id: seq, kind, amount, x, y };
  emit("target-focus", { x, y, active: true });

  lifetimeTimer = setTimeout(() => {
    registerMiss();
  }, getCurrentTargetLifetime());
}

function handleHit() {
  if (!props.modelValue || !activeTarget.value) return;

  clearTimeout(lifetimeTimer);
  lifetimeTimer = null;

  const { kind, amount, x, y } = activeTarget.value;
  clearFocus();

  score.value += 1;
  emit("score-change", score.value);

  if (kind === "coin") {
    addCoin(amount, x, y);
  } else {
    addExp(amount,x,y);
  }

  spawnTimer = setTimeout(() => {
    if (props.modelValue) {
      spawnTarget();
    }
  }, getCurrentSpawnDelay());
}

function startNewRun() {
  clearTimers();
  clearFocus();
  misses.value = 0;
  score.value = 0;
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
        misses.value = 0;
        score.value = 0;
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
  <!-- Мгновенная красная вспышка при проигрыше (вне v-if="modelValue", чтобы успела мигнуть при закрытии) -->
  <div
      v-if="isRedFlash"
      class="absolute inset-0 z-65 bg-red-600/45 pointer-events-none transition-opacity duration-150"
  />

  <div
      ref="gameLayerRef"
      v-if="modelValue"
      @pointerdown.stop
      class="absolute inset-0 z-60 pointer-events-auto select-none touch-none"
  >
    <div
        @pointerdown.stop
        class="absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2 px-3 py-1 rounded-full bg-slate-950/65 backdrop-blur-xs border border-white/15 shadow-[0_4px_12px_rgba(0,0,0,0.35)] text-white text-[10.5px] font-bold tracking-wide"
    >
      <div class="flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.9)]"></span>
        <span class="text-white/75 font-semibold">Счёт</span>
        <span class="text-amber-300 font-extrabold tabular-nums">{{ score }}</span>
      </div>

      <div class="h-3 w-px bg-white/15"></div>

      <div class="flex items-center gap-1.5">
        <span class="text-white/75 font-semibold">Промахи</span>
        <span
            class="px-1.5 py-0.5 rounded-md font-extrabold tabular-nums transition-colors"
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
          : 'bg-sky-400/95 border-2 border-white text-sky-950 font-extrabold text-xs'
      "
    >
      <img
          v-if="activeTarget.kind === 'coin' && coinImg"
          :src="`${coinImg}?v=${APP_VERSION}`"
          alt="Coin"
          class="w-7 h-7 object-contain pointer-events-none"
      />
      <img
          v-else-if="activeTarget.kind === 'exp' && expImg"
          :src="`${expImg}?v=${APP_VERSION}`"
          alt="XP"
          class="w-7 h-7 object-contain pointer-events-none"
      />
      <span v-else>
        +{{ activeTarget.amount }}
      </span>
    </button>
  </div>
</template>
