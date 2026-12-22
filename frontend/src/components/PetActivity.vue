<script setup>

import {gameData, isTapGameOpen, showMoodModal} from "@/scripts/useGameStore.js";
import {currentBet} from "@/scripts/saloonScripts/twentyOneGame.js";
import i18n from "@/scripts/locales/i18n.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";
import {isFortuneOpen} from "@/scripts/fortune.js";
import {requestModal} from "@/scripts/modalQueue.js";

function openFortuneFromButton() {
  isFortuneOpen.value = true;
  requestModal("fortune");
}

function openMoodFromButton() {
  showMoodModal.value = true;
  requestModal("mood");
}

function goToSaloon() {
  const coins = Number(gameData?.value?.coins ?? gameData?.coins) || 0;
  if (coins < 50 && !currentBet.value) {
    alert(i18n.global.t('minigames_access.jackpot_min_coins'));
    return;
  }
  if (gameData.foodLevel < 3) {
    alert(i18n.global.t('minigames_access.jackpot_fed'));
    return;
  }
  if (gameData.energy < 3) {
    alert(i18n.global.t('minigames_access.jackpot_energy'));
    return;
  }
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.location.href = '/saloon';
}

function goToCatchTheFood() {
  if (gameData.foodLevel < 3) {
    alert(i18n.global.t('minigames_access.food_catch_fed'));
    return;
  }
  if (gameData.energy < 3) {
    alert(i18n.global.t('minigames_access.food_catch_energy'));
    return;
  }
  window.location.href = '/thefoodgame';
}

function Match3Game() {
  if (gameData.foodLevel < 3) {
    alert(i18n.global.t('minigames_access.fruit_fresh_fed'));
    return;
  }
  if (gameData.energy < 3) {
    alert(i18n.global.t('minigames_access.fruit_fresh_energy'));
    return;
  }
  window.location.href = '/match3game';
}
</script>

<template>
  <div v-show="gameData.level>1 && !gameData.isGameOver && !isTapGameOpen" class="absolute gap-1.5 flex flex-col right-1 top-28 select-none">

    <!-- Колесо фортуны -->
    <div @click="openFortuneFromButton()" class="bg-purple-300/50 overflow-hidden rounded-full border-2 border-purple-400 cursor-pointer shadow-md active:scale-95 transition-transform">
      <div class="w-10 h-10 sm:w-11 sm:h-11 bg-contain bg-no-repeat bg-center" :style="{ backgroundImage: `url('/gamePlay/fortune_icons.webp?v=${APP_VERSION}')` }"></div>
    </div>

    <!-- Салон / Джекпот -->
    <div class="relative rounded-full overflow-hidden cursor-pointer  shadow-md active:scale-95 transition-transform" @click="gameData.level >= 10 && goToSaloon()">
      <div v-if="gameData.level < 10" class="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center text-center pointer-events-none rounded-full">
        <span class="text-amber-400 font-bold text-[8px] tracking-wide leading-tight">🔒 10lvl</span>
      </div>
      <div class="bg-red-300/50 overflow-hidden rounded-full border-2 border-red-600" style="box-shadow: inset 0 -3px 1px -1px rgba(0, 0, 0, 0.2);">
        <div class="w-10 h-10 sm:w-11 sm:h-11 bg-contain bg-no-repeat bg-center" :style="{ backgroundImage: `url('/gamePlay/jackpot_icon.webp?v=${APP_VERSION}')` }"></div>
      </div>
    </div>

    <!-- Ловля еды -->
    <div @click="goToCatchTheFood()" class="bg-orange-300/50 overflow-hidden rounded-full border-2 border-orange-400 cursor-pointer shadow-md active:scale-95 transition-transform" style="box-shadow: inset 0 -3px 1px -1px rgba(0, 0, 0, 0.2);">
      <div class="w-10 h-10 sm:w-11 sm:h-11 bg-contain bg-no-repeat bg-center" :style="{ backgroundImage: `url('/gamePlay/cart_for_game.webp?v=${APP_VERSION}')` }"></div>
    </div>

    <!-- Три в ряд (Beta) -->
    <div @click="Match3Game()" class="bg-green-300/50 relative overflow-hidden rounded-full border-2 border-yellow-400 cursor-pointer shadow-md active:scale-95 transition-transform" style="box-shadow: inset 0 -3px 1px -1px rgba(0, 0, 0, 0.2);">
      <div class="w-10 h-10 sm:w-11 sm:h-11 bg-contain bg-no-repeat bg-center" :style="{ backgroundImage: `url('/gamePlay/fruit_fresh_icon.webp?v=${APP_VERSION}')` }"></div>
      <div class="absolute inset-0 flex flex-col items-center justify-end pb-0.5 text-center pointer-events-none bg-black/10">
        <span class="text-amber-300 font-extrabold text-[7px] text-shadow-xs text-shadow-black">Beta</span>
      </div>
    </div>

    <!-- Mood-->
<!--    <div @click="openMoodFromButton()" class="bg-blue-300/50 relative overflow-hidden rounded-full border-2 border-green-400 cursor-pointer shadow-md active:scale-95 transition-transform" style="box-shadow: inset 0 -3px 1px -1px rgba(0, 0, 0, 0.2);">-->
<!--      <div class="w-10 h-10 sm:w-11 sm:h-11 bg-contain bg-no-repeat bg-center" :style="{ backgroundImage: `url('/mood/emoji/${gameData.user_mood?gameData.user_mood.trim().replace(/\s+/g, '_'):'good'}_mood.webp?v=${APP_VERSION}')` }"></div>-->
<!--    </div>-->
  </div>
</template>

<style scoped>
</style>