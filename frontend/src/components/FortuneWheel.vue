<script setup>
import {
  canSpin,
  currentSpinPrice,
  formattedCooldown,
  fortuneRewards,
  getSectorStyle,
  isFortuneOpen,
  isSpinning, snoozeFortune,
  spinWheel,
  wheelRotation
} from "@/scripts/fortune.js";
import { gameData, isTutorialCompleted } from "@/scripts/useGameStore.js";
import { activeModal, requestModal, releaseModal } from "@/scripts/modalQueue.js";
import { computed, onMounted, watch } from "vue";

const canShowFortune = computed(() =>
    Boolean(isTutorialCompleted.value && !gameData.isGameOver && gameData.level > 1)
);

const isFortuneVisible = computed(() =>
    Boolean(isFortuneOpen.value && activeModal.value === "fortune" && canShowFortune.value)
);

function syncFortuneQueue() {
  if (canSpin.value && canShowFortune.value) {
    isFortuneOpen.value = true;
    requestModal("fortune");
  }
}

function closeFortuneModal() {
  snoozeFortune();
  isFortuneOpen.value = false;
  releaseModal("fortune");
}

onMounted(() => {
  syncFortuneQueue();
});

watch([canSpin, canShowFortune], () => {
  syncFortuneQueue();
});

watch(isFortuneOpen, (val) => {
  if (val) {
    requestModal("fortune");
  } else {
    releaseModal("fortune");
  }
});
</script>

<template>
  <div class="fortune-overlay" v-if="isFortuneVisible">
    <div class="fortune-card">
      <button
          class="absolute top-2 right-3 text-3xl text-red-600 font-bold hover:text-red-800 transition-colors"
          @click="closeFortuneModal"
      >
        X
      </button>

      <h2 class="title">{{ $t(`wheel_of_fortune`) }}</h2>
      <p class="subtitle">{{ $t(`spin_and_win`) }}</p>

      <!-- Стрелка-указатель -->
      <div class="pointer-wrapper">
        <div class="pointer"></div>
      </div>

      <!-- Вращающийся диск -->
      <div class="wheel-outer">
        <div
            class="wheel-inner"
            :style="{
              transform: `rotate(${wheelRotation}deg)`,
              transition: isSpinning ? 'transform 3s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none'
            }"
        >
          <!-- Секторы (кусочки пирога) -->
          <div
              v-for="(reward, index) in fortuneRewards"
              :key="reward.id"
              class="sector"
              :style="getSectorStyle(index)"
          >
            <div class="sector-content relative" v-if="reward.icon">
              <img :src="reward.icon" :alt="reward.name" />
              <span class="absolute bottom-0">{{ reward.name }}</span>
            </div>
          </div>
        </div>
        <!-- Центральная заглушка -->
        <div class="wheel-center-cap"></div>
      </div>

      <!-- Кнопка вращения / Таймер -->
      <button
          class="spin-button"
          :disabled="(!canSpin && gameData.coins < currentSpinPrice) || isSpinning"
          @click="spinWheel"
      >
        <span v-if="isSpinning">{{ $t('spinning') }}</span>
        <span v-else-if="canSpin">{{ $t('free_spin') }}</span>
        <div class="flex gap-1 justify-center items-center" v-else-if="gameData.coins >= currentSpinPrice">
          <img src="/gamePlay/coin.webp" class="w-5 h-5" alt="">
          <p>{{ currentSpinPrice }} {{ $t(`coins`) }}</p>
        </div>
        <div class="flex gap-1 justify-center items-center" v-else>
          <img src="/gamePlay/coin.webp" class="w-5 h-5" alt="">
          <p>{{ currentSpinPrice }} {{ $t(`coins`) }}</p>
        </div>
      </button>
      <p v-show="!canSpin">{{ $t(`free_in`) }} {{ formattedCooldown }}</p>
      <div class="py-2 flex items-center gap-1 justify-end">
        <span class="text-slate-400 text-sm">{{ $t(`balance`) }}</span>
        <span class="text-amber-400 font-bold text-xs flex items-center gap-1 tabular-nums">
          <img class="w-5" src="/gamePlay/coin.webp" alt=""> {{ gameData.coins }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fortune-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.fortune-card {
  background: linear-gradient(135deg, #2b1055, #7597de);
  border: 4px solid #ffd700;
  border-radius: 24px;
  padding: 14px 16px;
  width: 320px;
  text-align: center;
  color: white;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
  position: relative;
}

.title {
  margin: 0;
  font-size: 22px;
  color: #ffd700;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.5);
}

.subtitle {
  font-size: 12px;
  margin: 4px 0 16px;
  opacity: 0.8;
}

.pointer-wrapper {
  position: relative;
  z-index: 10;
  height: 0;
}

.pointer {
  width: 0;
  height: 0;
  border-left: 14px solid transparent;
  border-right: 14px solid transparent;
  border-top: 26px solid #ff4757;
  margin: 0 auto;
  filter: drop-shadow(0 3px 2px rgba(0, 0, 0, 0.6));
}

.wheel-outer {
  width: 250px;
  height: 250px;
  margin: 12px auto 20px;
  border-radius: 50%;
  border: 6px solid #ffd700;
  box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.5), 0 0 15px rgba(255, 215, 0, 0.4);
  position: relative;
  overflow: hidden;
}

.wheel-inner {
  width: 100%;
  height: 100%;
  position: relative;
  border-radius: 50%;
}

.sector {
  position: absolute;
  width: 100%;
  height: 100%;
  top: 0;
  left: 0;
  transform-origin: 50% 50%;
  border-right: 1px solid rgba(255, 255, 255, 0.2);
}

.sector-content {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 10px;
  font-weight: bold;
  color: #ffffff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.8);
  width: 60px;
}

.sector-content img {
  width: 40px;
  height: 40px;
  margin-bottom: 2px;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5));
}

.wheel-center-cap {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 36px;
  height: 36px;
  background: radial-gradient(circle, #ffd700, #b8860b);
  border: 3px solid #ffffff;
  border-radius: 50%;
  box-shadow: 0 0 8px rgba(0, 0, 0, 0.5);
  z-index: 5;
}

.spin-button {
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 12px;
  background: linear-gradient(180deg, #ff4757, #ff6b81);
  color: white;
  font-size: 16px;
  font-weight: bold;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(255, 71, 87, 0.4);
  transition: transform 0.1s, opacity 0.2s;
}

.spin-button:active {
  transform: scale(0.98);
}

.spin-button:disabled {
  background: #57606f;
  box-shadow: none;
  cursor: not-allowed;
  opacity: 0.8;
}
</style>