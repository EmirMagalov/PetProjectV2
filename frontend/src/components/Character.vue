<script setup>
import Tails from "@/components/Tails.vue";
import PetHeadwear from "@/components/PetHeadwear.vue";
import PetClothes from "@/components/PetClothes.vue";
import {
  blink,
  bodyType,
  characterPath,
  FatPlayCount,
  gameData,
  isBadMood,
  isPopping,
  isVibrating,
  lifeStage,
  lowEnergy,
  mouth,
  dropZoneRef,
  showStatus, isTutorialCompleted,
} from "@/scripts/useGameStore.js";
import { APP_VERSION } from "@/scripts/imageVersion.js";
import { batheStatus, isHovered } from "@/scripts/dragAndDrop.js";
import {
  addCoin,
  comboClicks,
  comboMultiplier, isCombo5Over,
  isComboAnimating,
  pupilOffset, spawnHeart,
} from "@/scripts/actions.js";
import { addExp } from "@/scripts/level.js";
import { computed, onUnmounted, ref, watch } from "vue";
import Brow from "@/components/Decorations/Brow.vue";
import {currentClothesItem} from "@/scripts/basket.js";
import PetStinky from "@/components/PetStinky.vue";
import GameOverNoteModal from "@/components/GameOverNoteModal.vue";
const isNoteOpen = ref(false)
const isFlips = ref(false);
const isEggShaking = ref(false);
// 'right' — приподнята только правая, 'both' — обе, '' — исходное положение

function triggerPop() {
  isPopping.value = true;

  setTimeout(() => {
    isPopping.value = false;
  }, 200);
}

function handleEggClick() {
  addExp(0.8);
  if (isFlips.value || isEggShaking.value) return;

  const randomChance = Math.random();
  if (randomChance < 0.25) {
    isFlips.value = true;
    setTimeout(() => {
      isFlips.value = false;
    }, 750);
  } else {
    isEggShaking.value = true;
    setTimeout(() => {
      isEggShaking.value = false;
    }, 400);
  }
}

let comboHideTimer = null;
let comboTimer = null;
let vibrateTimer = null;

let activePointerId = null;

function handleCharacterClick(event) {
  if (event && event.pointerId !== undefined) {
    if (activePointerId !== null && activePointerId !== event.pointerId) {
      return; // Второй палец игнорируем полностью
    }
    activePointerId = event.pointerId;
  }

  isVibrating.value = true;
  if (comboHideTimer) clearTimeout(comboHideTimer);
  if (vibrateTimer) clearTimeout(vibrateTimer);
  if (comboTimer) clearTimeout(comboTimer);

  vibrateTimer = setTimeout(() => {
    isVibrating.value = false;
  }, 400);

  triggerPop();
  spawnHeart();
  if (!isCombo5Over.value) isComboAnimating.value = true;

  comboHideTimer = setTimeout(() => {
    isComboAnimating.value = false;
  }, 800);

  comboTimer = setTimeout(() => {
    comboClicks.value = 0;
    comboMultiplier.value = 1;
  }, 900);

  if (gameData.isFat) {
    FatPlayCount.value++;
    if (gameData.fatCount - FatPlayCount.value <= 0) {
      gameData.isFat = false;
      showStatus("lostWeight");
      FatPlayCount.value = 0;
      gameData.fastfoodStreak = 0;
      addExp(10);
      addCoin(10);
    }
  }
}

function releasePointer(event) {
  if (!event || event.pointerId === undefined || event.pointerId === activePointerId) {
    activePointerId = null;
  }
}

function getEggsAsset() {
  if (gameData.exp >= 80) return `/character/egg_pahse_five.webp?v=${APP_VERSION}`;
  if (gameData.exp >= 60) return `/character/egg_pahse_four.webp?v=${APP_VERSION}`;
  if (gameData.exp >= 40) return `/character/egg_pahse_three.webp?v=${APP_VERSION}`;
  if (gameData.exp >= 20) return `/character/egg_pahse_two.webp?v=${APP_VERSION}`;
  return `/character/egg_pahse_one.webp?v=${APP_VERSION}`;
}
</script>

<template>
  <!-- Персонаж (исходный контейнер w-45 h-45, ничего не сжимается) -->
  <div
      @pointerdown="handleCharacterClick($event)"
      @pointerup="releasePointer($event)"
      @pointercancel="releasePointer($event)"
      @pointerleave="releasePointer($event)"
      v-if="gameData.level > 1 && !gameData.isGameOver"
      class="absolute flex  justify-center items-center w-45 h-45 "
      :class="[isPopping ? 'animate-pop' : '']"
  >
    <!-- Точечная кликабельная зона поверх персонажа -->
<!--    <div-->
<!--       -->
<!--        class="absolute bg-red-100 z-30 w-20 h-20 top-25 cursor-pointer pointer-events-auto"-->
<!--    ></div>-->

    <Tails class="z-0 pointer-events-none" />
    <PetHeadwear />
    <PetClothes />

    <div ref="dropZoneRef" class="absolute w-45 h-45 pointer-events-none">
      <div
          v-if="isCombo5Over"
          class="steam-container absolute  left-1/2 -translate-x-1/2 w-24 h-16 z-25 pointer-events-none select-none"
          :class="lifeStage==='kid'?'top-17':'top-10'"
          aria-hidden="true"
      >
        <span class="steam-puff steam-puff-1"></span>
        <span class="steam-puff steam-puff-2"></span>
        <span class="steam-puff steam-puff-3"></span>
      </div>
      <!-- Худое тело -->
      <img
          :src="`${characterPath}/main_body.webp?v=${APP_VERSION}`"
          alt="skinny body"
          class="absolute inset-0 w-full h-full object-contain body-fade"
          :class="bodyType === 'skinny' ? 'opacity-100' : 'opacity-0'"
      />

      <!-- Нормальное тело -->
      <img
          :src="`${characterPath}/main_body.webp?v=${APP_VERSION}`"
          alt="normal body"
          class="absolute inset-0 w-full h-full object-contain body-fade"
          :class="bodyType === 'normal' ? 'opacity-100' : 'opacity-0'"
      />

      <!-- Толстое тело -->
      <img
          :src="`${characterPath}/fat_body.webp?v=${APP_VERSION}`"
          alt="fat body"
          class="absolute inset-0 w-full h-full object-contain body-fade"
          :class="bodyType === 'fat' ? 'opacity-100' : 'opacity-0'"
      />
    </div>

    <img
        v-show="gameData.old_1_phase"
        :src="`${characterPath}/wrinkles_1_phase.webp?v=${APP_VERSION}`"
        class="absolute w-45 z-5 pointer-events-none"
        alt=""
    />
    <img
        v-show="gameData.old_2_phase"
        :src="`${characterPath}/wrinkles_2_phase.webp?v=${APP_VERSION}`"
        class="absolute w-45 z-5 pointer-events-none"
        alt=""
    />

<!--    <img-->
<!--        v-show="isBadMood && lifeStage === 'adult'"-->
<!--        src="/character/claws.webp"-->
<!--        class="absolute w-45 z-11 pointer-events-none"-->
<!--        alt=""-->
<!--    />-->
    <img
        v-show="isBadMood && lifeStage === 'adult' && isHovered && !batheStatus"
        src="/character/fangs.webp"
        class="absolute w-45 z-11 pointer-events-none"
        alt=""
    />
    <img
        :src="`${characterPath}/ears.webp?v=${APP_VERSION}`"
        class="absolute z-5 w-45 pointer-events-none"
        alt=""
    />

    <img
        v-show="gameData.sick || isCombo5Over"
        :src="`${characterPath}/drunk.webp?v=${APP_VERSION}`"
        class="absolute z-6 w-45 pointer-events-none"
        alt=""
    />
    <img
        v-show="gameData.sick"
        :src="`${characterPath}/sick.webp?v=${APP_VERSION}`"
        class="absolute w-45 pointer-events-none z-10"
        alt=""
    />
    <img
      v-show="bodyType === 'skinny'"
      :src="`gamePlay/stomach.webp?v=${APP_VERSION}`"
      :class="lifeStage === 'adult'?' top-38 w-4 ml-5':' top-40 w-2.5 ml-3'"
      class="absolute bg-amber-200/90 rounded-full  pointer-events-none z-11 animate-pulse"
      alt=""
  />
    <img
        v-show="bodyType === 'skinny' && !currentClothesItem"
        :src="`${characterPath}/ribs.webp?v=${APP_VERSION}`"
        class="absolute pointer-events-none z-10 opacity-10"
        alt=""
    />

    <!-- Глаза и зрачки -->
    <div v-if="(!blink && !gameData.sleep && !isVibrating) || isCombo5Over" class="pointer-events-none">
      <div v-show="lowEnergy" class="absolute inset-0 flex justify-center items-center z-10">
        <img :src="`${characterPath}/bags_left.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
        <img :src="`${characterPath}/bags_right.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
      </div>

      <div class="absolute inset-0 flex justify-center items-center pointer-events-none">
        <img :src="`${characterPath}/eye_left.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
        <img :src="`${characterPath}/eye_right.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
      </div>

      <!-- Зрачки -->
      <div class="absolute inset-0 flex justify-center items-center pointer-events-none">
        <div
            class="absolute inset-0 flex justify-center items-center pupils-look"
            :style="{ transform: `translate(${pupilOffset.x}px, ${pupilOffset.y}px)` }"
        >
          <img :src="`${characterPath}/eye_pupils_left.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
          <img :src="`${characterPath}/eye_pupils_right.webp?v=${APP_VERSION}`" class="absolute w-45" alt="" />
        </div>
      </div>
    </div>
    <img
        v-else
        :src="`${characterPath}/eye_close.webp?v=${APP_VERSION}`"
        class="absolute w-45 pointer-events-none"
        alt=""
    />

    <Brow/>

    <img
        :src="mouth"
        :class="isVibrating ? 'animate-vibrate' : ''"
        class="absolute w-45 pointer-events-none"
        alt=""
    />
    <PetStinky/>
  </div>

  <!-- Яйцо -->
  <div
      v-else-if="gameData.level <=1  && !gameData.isGameOver"
      @click="handleEggClick"
      class="absolute flex justify-center items-center bottom-10 w-22 h-22 cursor-pointer transition-transform select-none touch-none"
      :class="[
      isFlips ? 'animate-pet-jump-flip' : '',
      isEggShaking ? 'animate-cs-egg' : '',
    ]"
  >
    <img :src="getEggsAsset()" alt="Egg" class="pointer-events-none" />
  </div>
  <div class="absolute bottom-2 z-30 w-20" @click="isNoteOpen = true" v-else >
    <img
        class="w-full h-full cursor-pointer animate-opacity transition-transform duration-150 hover:scale-105 active:scale-95"
        :src="`/gamePlay/a_note_on_the_floor.webp?v=${APP_VERSION}`"
        alt="Записка"

    />
  </div>
  <GameOverNoteModal v-model="isNoteOpen"  />
</template>

<style scoped>
@keyframes opacity {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}

.animate-opacity {
  animation: opacity 2s ease-in-out infinite;
}
.steam-puff {
  position: absolute;
  bottom: 4px;
  border-radius: 9999px;
  background: radial-gradient(
      circle at 45% 45%,
      rgba(255, 255, 255, 0.95),
      rgba(224, 242, 254, 0.65) 55%,
      rgba(255, 255, 255, 0) 100%
  );
  filter: blur(2px) drop-shadow(0 0 4px rgba(255, 255, 255, 0.8));
  opacity: 0;
  will-change: transform, opacity;
}

.steam-puff-1 {
  left: 22%;
  width: 16px;
  height: 22px;
  animation: steamRiseLeft 1.7s ease-out infinite;
}

.steam-puff-2 {
  left: 44%;
  width: 18px;
  height: 26px;
  animation: steamRiseCenter 2s ease-out 0.6s infinite;
}

.steam-puff-3 {
  left: 64%;
  width: 15px;
  height: 20px;
  animation: steamRiseRight 1.6s ease-out 1.1s infinite;
}

@keyframes steamRiseLeft {
  0% {
    opacity: 0;
    transform: translate(0, 6px) scale(0.7);
  }
  25% {
    opacity: 0.9;
  }
  75% {
    opacity: 0.45;
  }
  100% {
    opacity: 0;
    transform: translate(-6px, -22px) scale(1.35);
  }
}

@keyframes steamRiseCenter {
  0% {
    opacity: 0;
    transform: translate(0, 6px) scale(0.75);
  }
  25% {
    opacity: 0.95;
  }
  75% {
    opacity: 0.5;
  }
  100% {
    opacity: 0;
    transform: translate(2px, -26px) scale(1.45);
  }
}

@keyframes steamRiseRight {
  0% {
    opacity: 0;
    transform: translate(0, 6px) scale(0.7);
  }
  25% {
    opacity: 0.85;
  }
  75% {
    opacity: 0.4;
  }
  100% {
    opacity: 0;
    transform: translate(6px, -20px) scale(1.3);
  }
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1) translateY(0);
  }
  50% {
    transform: scale(1.15) translateY(0px);
  }
}

.animate-pulse {
  animation: pulse 1s ease-in-out infinite;
}
@keyframes floatCombo {
  0% {
    transform: translate(70px, -70px) scale(1) rotate(15deg);
  }
  25% {
    transform: translate(70px, -70px) scale(1) rotate(-15deg);
  }
  50% {
    transform: translate(70px, -70px) scale(1) rotate(15deg);
  }
  75% {
    transform: translate(70px, -70px) scale(1) rotate(-15deg);
  }
  100% {
    transform: translate(70px, -70px) scale(1) rotate(15deg);
  }
}

.animate-float-combo {
  animation: floatCombo 0.5s ease-in-out infinite;
}

.combo-fade-enter-active,
.combo-fade-leave-active {
  transition: opacity 1s ease, transform 0.5s ease;
}

.combo-fade-enter-from,
.combo-fade-leave-to {
  opacity: 0;
  transform: scale(0.6) translateY(10px);
}

@keyframes comboLevelBurst {
  0% {
    transform: scale(1) rotate(-12deg);
    filter: brightness(2.2) drop-shadow(0 0 10px rgba(255, 220, 90, 0.95));
  }
  45% {
    transform: scale(1.2) rotate(10deg);
    filter: brightness(1.6) drop-shadow(0 0 14px rgba(255, 180, 40, 0.8));
  }
  100% {
    transform: scale(1) rotate(0deg);
    filter: brightness(1) drop-shadow(0 0 0 transparent);
  }
}

.combo-level-burst {
  animation: comboLevelBurst 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes popCharacter {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.05);
  }
  100% {
    transform: scale(1);
  }
}

.animate-pop {
  animation: popCharacter 0.2s ease-out;
}

@keyframes vibrate {
  0% {
    transform: translate(1px, 1px);
  }
  50% {
    transform: translate(-0.1px, -0.1px);
  }
  100% {
    transform: translate(-0.1px, 0.1px);
  }
}

.animate-vibrate {
  animation: vibrate 0.5s linear infinite;
  display: inline-block;
}

.pupils-look {
  transition: transform 0.4s cubic-bezier(0.25, 1, 0.5, 1);
}

@keyframes sleep-breath {
  0%, 100% {
    transform: scale(1) translateY(0);
  }
  50% {
    transform: scale(1.03) translateY(2px);
  }
}

@keyframes float-z {
  0% {
    opacity: 0;
    transform: translate(0, 0) scale(0.6) rotate(-10deg);
  }
  30% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(25px, -35px) scale(1.2) rotate(10deg);
  }
}

.animate-sleep {
  animation: sleep-breath 3s ease-in-out infinite;
}

.z-1 {
  animation: float-z 2.5s ease-in-out infinite;
}

.z-2 {
  animation: float-z 2.5s ease-in-out infinite;
  animation-delay: 1.2s;
  font-size: 0.8rem;
}

@keyframes quickPulse {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.05);
  }
}

.animate-quick-pulse {
  animation: quickPulse 0.6s ease-in-out infinite;
}

@keyframes petJumpFlip {
  0% {
    transform: translateY(0) scale(1, 1) rotate(0deg);
  }
  20% {
    transform: translateY(5px) scale(1.1, 0.9) rotate(0deg);
  }
  40% {
    transform: translateY(-45px) scale(0.95, 1.05) rotate(180deg);
  }
  60% {
    transform: translateY(-60px) scale(1, 1) rotate(270deg);
  }
  100% {
    transform: translateY(0) scale(1, 1) rotate(360deg);
  }
}

.animate-pet-jump-flip {
  animation: petJumpFlip 0.75s cubic-bezier(0.25, 1, 0.5, 1) forwards;
  will-change: transform;
}

@keyframes csEggShake {
  0% {
    transform: translate(0, 0) rotate(0deg);
  }
  25% {
    transform: translate(-10px, 0) rotate(-12deg);
  }
  50% {
    transform: translate(0, 0) rotate(0deg);
  }
  75% {
    transform: translate(10px, 0) rotate(12deg);
  }
  100% {
    transform: translate(0, 0) rotate(0deg);
  }
}

.animate-cs-egg {
  animation: csEggShake 0.35s ease-in-out infinite;
  transform-origin: center center;
}
</style>