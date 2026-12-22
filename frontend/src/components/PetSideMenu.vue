<script setup>
import {
  gameData,
  FatPlayCount, showHunger, lowEnergy,
} from "@/scripts/useGameStore.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";
import {isCombo5Over} from "@/scripts/actions.js";
import {computed, onMounted, onUnmounted, ref} from "vue";

const DURATION_MS = 20000 // совпадает с COMBO5_DURATION_MS
const combo5Progress = ref(0)
let rafId = null

const combo5Deg = computed(() => combo5Progress.value * 360)

function updateCombo5Timer() {
  if (!isCombo5Over.value) {
    combo5Progress.value = 0
    rafId = requestAnimationFrame(updateCombo5Timer)
    return
  }

  const expireAt = Number(localStorage.getItem('combo5_expire_at') || 0)
  if (expireAt > 0) {
    const left = Math.max(0, expireAt - Date.now())
    combo5Progress.value = Math.min(1, Math.max(0, 1 - left / DURATION_MS))
  } else {
    combo5Progress.value = 1
  }

  rafId = requestAnimationFrame(updateCombo5Timer)
}

onMounted(() => {
  rafId = requestAnimationFrame(updateCombo5Timer)
})

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId)
})

</script>

<template>
  <div v-show="!gameData.isGameOver && gameData.level>1"
       class="absolute top-28 left-1  flex flex-col gap-1.5 pointer-events-none">

    <!-- (Sick) -->
    <div v-if="gameData.sick" class="relative flex items-center animate-pulse pointer-events-auto">
      <img class="relative w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow"
           :src="`/gamePlay/sick_icon.webp?v=${APP_VERSION}`" alt="">
    </div>

    <!-- (Hunger) -->
    <div v-else-if="!gameData.sick && showHunger" class="relative flex items-center animate-pulse pointer-events-auto">
      <img class="relative w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow"
           :src="`/gamePlay/hunger_icon.webp?v=${APP_VERSION}`" alt="">
    </div>

    <!-- (Tired) -->
    <div v-else-if="!gameData.sick && lowEnergy && !gameData.sleep"
         class="relative flex items-center animate-pulse pointer-events-auto">
      <img class="relative w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow"
           :src="`/gamePlay/tired_icon.webp?v=${APP_VERSION}`" alt="">
    </div>
    <!-- (LowFun) -->
    <div v-show="gameData.funLevel<10"
         class="relative flex items-center transition-transform duration-50 animate-pulse pointer-events-auto">
      <img class="relative w-11 h-11 sm:w-12 sm:h-12 object-contain drop-shadow"
           :src="`/gamePlay/boredom_icon.webp?v=${APP_VERSION}`" alt="">
    </div>
    <!-- (Fat) -->
    <div v-show="gameData.isFat"
         class="relative flex items-center transition-transform duration-50 animate-pulse pointer-events-auto">
      <img class="absolute left-4 w-6 h-6 object-contain z-10" src="/gamePlay/click_icon.webp" alt="">
      <img class="relative w-10 h-10 sm:w-11 sm:h-11 object-contain drop-shadow"
           :src="`/gamePlay/fat_icon.webp?v=${APP_VERSION}`" alt="">
      <p class="absolute left-5 text-shadow-xs text-shadow-amber-50 top-5 font-bold text-xs z-20 text-black">
        {{ gameData.fatCount - FatPlayCount }}</p>
    </div>
    <div
        v-show="isCombo5Over"
        class="relative flex items-center justify-center transition-transform duration-50 animate-float-teapot pointer-events-auto"
    >
      <!-- Цельный красный круговой таймер позади -->
      <div
          class="absolute inset-0 rounded-full pointer-events-none"
          :style="{
      background: `conic-gradient(from 0deg, rgba(51, 255, 51,0.85) ${combo5Deg}deg, rgba(239, 68, 68,0.85) ${combo5Deg}deg 360deg)`
    }"
      />

      <img
          class="relative z-10 w-13 h-13 sm:w-11 sm:h-11 object-contain drop-shadow"
          :src="`/gamePlay/teapot.webp?v=${APP_VERSION}`"
          alt=""
      />
    </div>


  </div>
</template>

<style scoped>

@keyframes floatTeapot {
  0% {
    transform: rotate(15deg);
  }
  25% {
    transform: rotate(-15deg);
  }
  50% {
    transform: rotate(15deg);
  }
  75% {
    transform: rotate(-15deg);
  }
  100% {
    transform: rotate(15deg);
  }
}

.animate-float-teapot {
  animation: floatTeapot 0.5s ease-in-out infinite;
}


@keyframes pulse {
  0%, 100% {
    transform: scale(1) translateY(0);
  }
  50% {
    transform: scale(1.03) translateY(1px);
  }
}

.animate-pulse {
  animation: pulse 0.5s ease-in-out infinite;
}
</style>