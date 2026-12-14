<script setup>
import {computed, ref, watch, onMounted, onUnmounted} from "vue";
import {gameData, isTapGameOpen, isTutorialCompleted, location} from "@/scripts/useGameStore.js";
import TapDropMiniGame from "@/components/TapDropMiniGame.vue";
import {pupilOffset} from "@/scripts/actions.js";

const LEVER_COOLDOWN_STORAGE_KEY = "tap_game_lever_cooldown_end_at";
const LEVER_COOLDOWN_MS = 20 * 1000;

const pressButtonRef = ref(null);
const leverCooldownRemainingMs = ref(0);
let leverCooldownEndAt = 0;
let leverCooldownRaf = null;

const isLeverCoolingDown = computed(() => leverCooldownRemainingMs.value > 0);

// Прогресс от 100% в начале кулдауна до 0% по завершении
const leverCooldownProgress = computed(() => {
  if (leverCooldownRemainingMs.value <= 0) return 0;
  return Math.min(100, Math.max(0, (leverCooldownRemainingMs.value / LEVER_COOLDOWN_MS) * 100));
});

function clearSavedCooldown() {
  try {
    localStorage.removeItem(LEVER_COOLDOWN_STORAGE_KEY);
  } catch (e) {}
}

function stopLeverCooldown({clearStorage = false} = {}) {
  if (leverCooldownRaf) {
    cancelAnimationFrame(leverCooldownRaf);
    leverCooldownRaf = null;
  }
  leverCooldownEndAt = 0;
  leverCooldownRemainingMs.value = 0;
  if (clearStorage) {
    clearSavedCooldown();
  }
}

function tickLeverCooldown() {
  const left = Math.max(0, leverCooldownEndAt - Date.now());
  leverCooldownRemainingMs.value = left;
  if (left > 0) {
    leverCooldownRaf = requestAnimationFrame(tickLeverCooldown);
  } else {
    leverCooldownRaf = null;
    clearSavedCooldown();
  }
}

function startLeverCooldown(durationMs = LEVER_COOLDOWN_MS, endAtTimestamp = null) {
  stopLeverCooldown();
  const safeDuration = Math.min(LEVER_COOLDOWN_MS, Math.max(0, durationMs));
  const resolvedEndAt = endAtTimestamp ?? (Date.now() + safeDuration);
  const left = Math.max(0, resolvedEndAt - Date.now());

  if (left <= 0) {
    clearSavedCooldown();
    return;
  }

  leverCooldownEndAt = resolvedEndAt;
  leverCooldownRemainingMs.value = left;
  try {
    localStorage.setItem(LEVER_COOLDOWN_STORAGE_KEY, String(resolvedEndAt));
  } catch (e) {}

  leverCooldownRaf = requestAnimationFrame(tickLeverCooldown);
}

function restoreLeverCooldown() {
  try {
    const raw = localStorage.getItem(LEVER_COOLDOWN_STORAGE_KEY);
    const savedEndAt = Number(raw);
    if (!Number.isFinite(savedEndAt) || savedEndAt <= 0) {
      clearSavedCooldown();
      return;
    }

    const left = savedEndAt - Date.now();
    if (left > 0) {
      startLeverCooldown(left, savedEndAt);
    } else {
      clearSavedCooldown();
    }
  } catch (e) {}
}

watch(isTapGameOpen, (isOpen, wasOpen) => {
  if (wasOpen && !isOpen) {
    startLeverCooldown();
  } else if (isOpen) {
    stopLeverCooldown({clearStorage: true});
  }
});

function togglePressButton() {
  if (!isTapGameOpen.value && isLeverCoolingDown.value) return;
  isTapGameOpen.value = !isTapGameOpen.value;
}

// === Адаптивное масштабирование под разные мобильные устройства ===
function handleTargetFocus({x, y, active}) {
  if (!active || x == null || y == null) {
    pupilOffset.value = {x: 0, y: 0};
    return;
  }

  // Центр персонажа на холсте 300x270
  const centerX = 150;
  const centerY = 135;
  const dx = x - centerX;
  const dy = y - centerY;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    pupilOffset.value = {x: 0, y: 0};
    return;
  }

  // Ограничиваем смещение зрачков, чтобы не вылезали за границы глазниц
  const maxOffset = 2;
  const nx = (dx / distance) * Math.min(Math.abs(dx) * 0.05, maxOffset);
  const ny = (dy / distance) * Math.min(Math.abs(dy) * 0.05, maxOffset);

  pupilOffset.value = {x: nx, y: ny};
}

onMounted(() => {
  if (!isTapGameOpen.value) {
    restoreLeverCooldown();
  }
});

onUnmounted(() => {
  if (leverCooldownRaf) {
    cancelAnimationFrame(leverCooldownRaf);
    leverCooldownRaf = null;
  }
});
</script>

<template>
  <div
      v-if="gameData.level>1 && isTutorialCompleted && (location === 'home' || location === 'food')"
      ref="pressButtonRef"
      @click.stop="togglePressButton"
      class="absolute z-25 right-20 top-3 flex flex-row items-center gap-1 select-none"
      :class="isLeverCoolingDown && !isTapGameOpen ? 'cursor-not-allowed opacity-85' : 'cursor-pointer'"
  >
    <img
        :src="isTapGameOpen ? '/gamePlay/lever_on.webp' : '/gamePlay/lever_off.webp'"
        class="w-2 h-auto object-contain relative"
        alt="lever"
    />

    <div
        class="w-1 h-3 absolute top-5 -right-1.5 rounded-full bg-emerald-400 overflow-hidden pointer-events-none"
    >
      <div
          v-if="isLeverCoolingDown && !isTapGameOpen"
          class="w-full h-full bg-red-500 transition-transform duration-75 ease-linear"
          :style="{ transform: `translateY(${100 - leverCooldownProgress}%)` }"
      />
    </div>
  </div>

  <TapDropMiniGame
      v-model="isTapGameOpen"
      :avoid-el="pressButtonRef"
      :target-lifetime-ms="1600"
      :spawn-delay-ms="650"
      @target-focus="handleTargetFocus"
  />
</template>