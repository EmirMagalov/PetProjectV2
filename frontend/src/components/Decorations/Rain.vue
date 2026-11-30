<script setup>
import { computed } from 'vue';
import {isBadMood, gameData} from "@/scripts/useGameStore.js";
import {weatherData, weatherFlags} from "@/scripts/weather.js";

// Проверяем, зима ли сейчас
const isWinter = computed(() => gameData.season === 'winter');

// Предрассчитываем капли дождя
const raindrops = Array.from({ length: 25 }, () => ({
  left: `${Math.random() * 100}%`,
  animationDuration: `${0.5 + Math.random() * 0.4}s`,
  animationDelay: `${Math.random() * 2}s`,
  opacity: 0.4 + Math.random() * 0.4
}));

// ❄️ Предрассчитываем снежинки (они крупнее, падают медленнее и плавно качаются)
const snowflakes = Array.from({ length: 30 }, () => ({
  left: `${Math.random() * 100}%`,
  size: `${3 + Math.random() * 4}px`, // Размер снежинки от 3px до 7px
  animationDuration: `${3 + Math.random() * 4}s`, // Падают медленно (3-7 секунд)
  animationDelay: `${Math.random() * 5}s`,
  opacity: 0.6 + Math.random() * 0.4
}));
</script>

<template>
  <Transition name="weather-fade">
    <div  class="absolute inset-0 pointer-events-none z-0 overflow-hidden">
      <!-- 🌫️ ТУМАН (мягкие статичные облачка, чуть плотнее) -->
      <div v-if="weatherFlags.isFog" class="fog-clouds-container">
        <div class="fog-puff fog-puff-1"></div>
        <div class="fog-puff fog-puff-2"></div>
        <div class="fog-puff fog-puff-3"></div>
        <div class="fog-puff fog-puff-4"></div>
        <div class="fog-puff fog-puff-5"></div>
        <div class="fog-puff fog-puff-6"></div>
        <div class="fog-puff fog-puff-7"></div>
        <div class="fog-puff fog-puff-8"></div>
        <div class="fog-puff fog-puff-9"></div>
        <div class="fog-puff fog-puff-10"></div>
        <div class="fog-puff fog-puff-11"></div>
        <div class="fog-puff fog-puff-12"></div>
        <div class="fog-puff fog-puff-13"></div>
        <div class="fog-puff fog-puff-14"></div>
        <div class="fog-puff fog-puff-15"></div>
        <div class="fog-puff fog-puff-16"></div>
        <div class="fog-puff fog-puff-17"></div>
        <div class="fog-puff fog-puff-18"></div>
        <div class="fog-puff fog-puff-19"></div>
        <div class="fog-puff fog-puff-20"></div>
      </div>
      <!-- 🌧️ ДОЖДЬ И МОЛНИИ (если НЕ зима) -->
      <div v-if="weatherFlags.isRain ">
        <div v-if="weatherFlags.isThunder" class="lightning-flash"></div>
        <div class="weather-container">
          <div
              v-for="(rain, index) in raindrops"
              :key="'rain-' + index"
              class="raindrop"
              :style="rain"
          ></div>
        </div>
      </div>

      <!-- ❄️ СНЕГ (если ЗИМА) -->
      <div v-if="weatherFlags.isSnow">
        <div
            v-for="(flake, index) in snowflakes"
            :key="'snow-' + index"
            class="snowflake"
            :style="{
              left: flake.left,
              width: flake.size,
              height: flake.size,
              animationDuration: flake.animationDuration,
              animationDelay: flake.animationDelay,
              opacity: flake.opacity
            }"
        ></div>
      </div>

    </div>
  </Transition>
</template>

<style scoped>

/* 🌫️ Статичный туман облачками */
.fog-clouds-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
}

.fog-puff {
  position: absolute;
  border-radius: 9999px;
  background: radial-gradient(
      circle at 45% 45%,
      rgba(255, 255, 255, 0.78) 0%,
      rgba(232, 244, 248, 0.48) 55%,
      rgba(232, 244, 248, 0) 78%
  );
  filter: blur(5px);
}

.fog-puff-1  { width: 115px; height: 34px; top: 18%; left: 2%;   opacity: 0.86; }
.fog-puff-2  { width: 130px; height: 36px; top: 20%; left: 34%;  opacity: 0.88; }
.fog-puff-3  { width: 115px; height: 32px; top: 22%; left: 68%;  opacity: 0.84; }
.fog-puff-4  { width: 125px; height: 35px; top: 30%; left: 16%;  opacity: 0.85; }
.fog-puff-5  { width: 140px; height: 38px; top: 32%; left: 46%;  opacity: 0.92; }
.fog-puff-6  { width: 110px; height: 31px; top: 35%; left: 74%;  opacity: 0.82; }
.fog-puff-7  { width: 120px; height: 34px; top: 43%; left: -4%;  opacity: 0.88; }
.fog-puff-8  { width: 135px; height: 37px; top: 45%; left: 28%;  opacity: 0.94; }
.fog-puff-9  { width: 145px; height: 40px; top: 48%; left: 56%;  opacity: 0.90; }
.fog-puff-10 { width: 115px; height: 32px; top: 52%; left: 8%;   opacity: 0.85; }
.fog-puff-11 { width: 130px; height: 36px; top: 56%; left: 38%;  opacity: 0.96; }
.fog-puff-12 { width: 125px; height: 35px; top: 58%; left: 68%;  opacity: 0.88; }
.fog-puff-13 { width: 120px; height: 33px; top: 65%; left: 2%;   opacity: 0.90; }
.fog-puff-14 { width: 140px; height: 38px; top: 67%; left: 26%;  opacity: 0.92; }
.fog-puff-15 { width: 135px; height: 36px; top: 69%; left: 54%;  opacity: 0.94; }
.fog-puff-16 { width: 115px; height: 32px; top: 74%; left: 75%;  opacity: 0.84; }
.fog-puff-17 { width: 130px; height: 35px; top: 78%; left: 14%;  opacity: 0.88; }
.fog-puff-18 { width: 145px; height: 40px; top: 81%; left: 42%;  opacity: 0.90; }
.fog-puff-19 { width: 120px; height: 33px; top: 86%; left: 64%;  opacity: 0.86; }
.fog-puff-20 { width: 125px; height: 34px; top: 88%; left: 24%;  opacity: 0.85; }

.weather-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

/* ❄️ Стили снежинок */
.snowflake {
  position: absolute;
  top: -10px;
  background: #ffffff;
  border-radius: 50%;
  filter: blur(0.6px); /* Делает снежок мягким и пушистым */
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
  animation: fallSnow linear infinite;
  will-change: transform;
}

/* Анимация падения снега с покачиванием */
@keyframes fallSnow {
  0% {
    transform: translateY(-10px) translateX(0);
  }
  50% {
    transform: translateY(150px) translateX(12px);
  }
  100% {
    transform: translateY(300px) translateX(-12px);
  }
}

/* 🌧️ Стили дождя */
.raindrop {
  position: absolute;
  top: -20px;
  width: 1.5px;
  height: 15px;
  background: linear-gradient(to bottom, transparent, rgba(174, 214, 241, 0.8));
  animation: fallRain linear infinite;
  will-change: transform;
}

@keyframes fallRain {
  0% { transform: translateY(0) rotate(10deg); }
  100% { transform: translateY(300px) rotate(10deg); }
}

/* ⚡ Молнии */
.lightning-flash {
  position: absolute;
  inset: 0;
  background-color: rgba(255, 255, 204, 0.85);
  opacity: 0;
  animation: lightning 7s ease-out infinite;
  animation-delay: 2s;
  will-change: opacity;
}

@keyframes lightning {
  0%, 91%, 100% { opacity: 0; }
  92% { opacity: 0.6; }
  93% { opacity: 0.1; }
  94% { opacity: 0.9; }
  96% { opacity: 0; }
}

/* Плавное появление погоды */
.weather-fade-enter-active,
.weather-fade-leave-active {
  transition: opacity 1s ease;
}

.weather-fade-enter-from,
.weather-fade-leave-to {
  opacity: 0;
}
</style>