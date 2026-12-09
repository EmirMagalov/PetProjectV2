<script setup>
import { computed, ref, watch, onUnmounted } from 'vue';
import { gameData } from "@/scripts/useGameStore.js";
import { weatherFlags } from "@/scripts/weather.js";

// Подставь свои пути или статические import'ы для картинок листьев
const autumnLeafImages = [
  'location/leaves_autumn.webp',
  'location/leaves_autumn.webp',
  'location/leaves_autumn.webp',
];

const warmSeasonLeafImages = [
  'location/leaves_green.webp',
  'location/leaves_green.webp',
  'location/leaves_green.webp',
];

// Проверяем текущий сезон
const isStrongWind = computed(() => {
  return Boolean(weatherFlags.value.isStrongWind) || Number(weatherFlags.value.windLevel) >= 30;
});

const activeLeafImages = computed(() => {
  if (gameData.season === 'autumn') {
    return autumnLeafImages;
  }
  if (
      gameData.season === 'spring' ||
      gameData.season === 'summer' ||
      (gameData.season === 'winter' && !weatherFlags.value.isSnowCover)
  ) {
    return warmSeasonLeafImages;
  }
  return [];
});

const hasLeaves = computed(() => activeLeafImages.value.length > 0);

const getLeafSrc = (index) => {
  const list = activeLeafImages.value;
  if (!list.length) return '';
  return list[index % list.length];
};

// Горизонтальное направление ветра:
// --wind-angle: 0deg (вправо) или 180deg (влево) для порывов
// --leaf-dir: 1 (вправо) или -1 (влево) для листьев с сохранением падения вниз
const lateralWindStyle = computed(() => {
  const flowAngle = Number(weatherFlags.value.windFlowAngle);
  if (!Number.isFinite(flowAngle)) {
    return { '--wind-angle': '180deg', '--leaf-dir': -1 };
  }

  const normalized = ((flowAngle % 360) + 360) % 360;
  const horizontal = Math.sin((normalized * Math.PI) / 180);

  if (Math.abs(horizontal) <= 0.25) {
    return { '--wind-angle': '180deg', '--leaf-dir': -1 };
  }

  const moveRight = horizontal > 0;
  return {
    '--wind-angle': moveRight ? '0deg' : '180deg',
    '--leaf-dir': moveRight ? 1 : -1,
  };
});

// Предрассчитываем до 55 капель дождя
const raindrops = Array.from({ length: 55 }, () => ({
  left: `${Math.random() * 100}%`,
  baseDuration: 0.5 + Math.random() * 0.35,
  animationDelay: `${Math.random() * 2}s`,
  opacity: 0.75 + Math.random() * 0.25
}));

// ❄️ Предрассчитываем до 60 снежинок
const snowflakes = Array.from({ length: 60 }, () => ({
  left: `${Math.random() * 100}%`,
  baseSize: 3 + Math.random() * 3.5,
  baseDuration: 3.2 + Math.random() * 3.5,
  animationDelay: `${Math.random() * 5}s`,
  opacity: 0.6 + Math.random() * 0.4
}));

const rainIntensity = computed(() => weatherFlags.value.rainIntensity || 'normal');
const snowIntensity = computed(() => weatherFlags.value.snowIntensity || 'normal');

const visibleRaindrops = computed(() => {
  const count = rainIntensity.value === 'light' ? 12 : rainIntensity.value === 'heavy' ? 50 : 25;
  const speedFactor = rainIntensity.value === 'light' ? 1.35 : rainIntensity.value === 'heavy' ? 0.65 : 1;
  return raindrops.slice(0, count).map((r) => ({
    left: r.left,
    animationDuration: `${(r.baseDuration * speedFactor).toFixed(2)}s`,
    animationDelay: r.animationDelay,
    opacity: rainIntensity.value === 'light' ? Math.min(0.7, r.opacity * 0.75) : r.opacity,
  }));
});

const visibleSnowflakes = computed(() => {
  const count = snowIntensity.value === 'light' ? 14 : snowIntensity.value === 'heavy' ? 55 : 30;
  const speedFactor = snowIntensity.value === 'light' ? 1.25 : snowIntensity.value === 'heavy' ? 0.25 : 1;
  const sizeFactor = snowIntensity.value === 'light' ? 0.8 : snowIntensity.value === 'heavy' ? 1.25 : 1;
  return snowflakes.slice(0, count).map((s) => ({
    left: s.left,
    size: `${(s.baseSize * sizeFactor).toFixed(1)}px`,
    animationDuration: `${(s.baseDuration * speedFactor).toFixed(2)}s`,
    animationDelay: s.animationDelay,
    opacity: snowIntensity.value === 'light' ? Math.min(0.75, s.opacity * 0.8) : s.opacity,
  }));
});

// 🧊 Предрассчитываем квадратные градины
const hailstones = Array.from({ length: 28 }, () => ({
  left: `${Math.random() * 100}%`,
  size: `${4 + Math.random() * 4}px`, // Размер квадрата от 4px до 8px
  animationDuration: `${0.75 + Math.random() * 0.45}s`,
  animationDelay: `${Math.random() * 1.6}s`,
  opacity: 0.85 + Math.random() * 0.15
}));

// 💨 Предрассчитываем порывы ветра
const windGusts = Array.from({ length: 10 }, (_, idx) => ({
  top: `${12 + idx * 8 + (Math.random() * 4 - 2)}%`,
  width: `${48 + Math.random() * 56}px`,
  animationDuration: `${1.1 + Math.random() * 1.1}s`,
  animationDelay: `${Math.random() * 2.5}s`,
  opacity: 0.25 + Math.random() * 0.35
}));

// 🍃 Параметры листьев для поочерёдного запуска с паузой
const leaves = Array.from({ length: 8 }, (_, idx) => ({
  id: idx,
  top: `${12 + ((idx * 10) % 76) + (Math.random() * 4 - 2)}%`,
  size: `${5 + Math.random() * 10}px`,
  durationMs: Math.round((1 + Math.random() * 2.2) * 1000),
  opacity: 0.7 + Math.random() * 0.3
}));

const LEAF_PAUSE_MS = 1500; // Пауза между листьями (в мс), когда ничего не летит
const activeLeaf = ref(null);
let leafIndex = 0;
let flightTimer = null;
let pauseTimer = null;

const clearLeafTimers = () => {
  if (flightTimer) {
    clearTimeout(flightTimer);
    flightTimer = null;
  }
  if (pauseTimer) {
    clearTimeout(pauseTimer);
    pauseTimer = null;
  }
};

const runNextLeaf = () => {
  clearLeafTimers();
  if (!hasLeaves.value) {
    activeLeaf.value = null;
    return;
  }

  const base = leaves[leafIndex % leaves.length];
  leafIndex = (leafIndex + 1) % leaves.length;

  const actualDurationMs = isStrongWind.value
      ? Math.round(base.durationMs * 0.6)
      : base.durationMs;

  activeLeaf.value = {
    ...base,
    uid: `${base.id}-${Date.now()}-${leafIndex}`,
    durationSec: `${(actualDurationMs / 1000).toFixed(2)}s`
  };

  flightTimer = setTimeout(() => {
    activeLeaf.value = null;

    pauseTimer = setTimeout(() => {
      runNextLeaf();
    }, LEAF_PAUSE_MS);
  }, actualDurationMs);
};

watch(
    hasLeaves,
    (enabled) => {
      if (enabled) {
        runNextLeaf();
      } else {
        clearLeafTimers();
        activeLeaf.value = null;
      }
    },
    { immediate: true }
);

onUnmounted(() => {
  clearLeafTimers();
});
</script>

<template>
  <Transition name="weather-fade">
    <div class="absolute inset-0 pointer-events-none z-0 overflow-hidden">
      <!-- 💨 ПОРЫВЫ ВЕТРА -->
      <div
          v-if="weatherFlags.isWindy"
          class="wind-gusts-container"
          :class="{ 'wind-gusts-strong': weatherFlags.isStrongWind }"
          :style="lateralWindStyle"
      >
        <div
            v-for="(gust, index) in windGusts"
            :key="'wind-' + index"
            class="wind-gust"
            :style="{
            top: gust.top,
            width: gust.width,
            animationDuration: weatherFlags.isStrongWind
              ? (parseFloat(gust.animationDuration) * 0.55).toFixed(2) + 's'
              : gust.animationDuration,
            animationDelay: gust.animationDelay,
            opacity: weatherFlags.isStrongWind ? Math.min(0.85, gust.opacity + 0.2) : gust.opacity
          }"
        ></div>
      </div>

      <!-- 🍃 ЛИСТЬЯ ПО СЕЗОНУ (ПО ОЧЕРЕДИ С ПАУЗОЙ) -->
      <div
          v-if="hasLeaves && isStrongWind"
          class="leaves-container"
          :style="lateralWindStyle"
      >
        <img
            v-if="activeLeaf"
            :key="activeLeaf.uid"
            :src="getLeafSrc(activeLeaf.id)"
            alt=""
            aria-hidden="true"
            class="leaf-img"
            :style="{
            top: activeLeaf.top,
            width: activeLeaf.size,
            height: activeLeaf.size,
            animationDuration: activeLeaf.durationSec,
            opacity: activeLeaf.opacity
          }"
        />
      </div>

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

      <!-- ⚡ МОЛНИИ ПРИ ГРОЗЕ -->
      <div v-if="weatherFlags.isThunder" class="lightning-flash"></div>

      <!-- 🌧️ ДОЖДЬ (обычный дождь или дождь при мокром снеге) -->
      <div
          v-if="weatherFlags.isRain || weatherFlags.isSleet"
          class="weather-container"
          :class="`rain-intensity-${rainIntensity}`"
      >
        <div
            v-for="(rain, index) in visibleRaindrops"
            :key="'rain-' + index"
            class="raindrop"
            :style="rain"
        ></div>
      </div>

      <!-- ❄️ СНЕГ (обычный снег или снег при мокром снеге) -->
      <div
          v-if="weatherFlags.isSnow || weatherFlags.isSleet"
          class="weather-container"
          :class="`snow-intensity-${snowIntensity}`"
      >
        <div
            v-for="(flake, index) in visibleSnowflakes"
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

      <!-- 🧊 ГРАД (квадраты) -->
      <div v-if="weatherFlags.isHail" class="weather-container">
        <div
            v-for="(stone, index) in hailstones"
            :key="'hail-' + index"
            class="hailstone"
            :style="{
            left: stone.left,
            width: stone.size,
            height: stone.size,
            animationDuration: stone.animationDuration,
            animationDelay: stone.animationDelay,
            opacity: stone.opacity
          }"
        ></div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
/* 💨 Порывы ветра */
.wind-gusts-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
  transform: rotate(var(--wind-angle, 180deg));
  transform-origin: center center;
}

.wind-gust {
  position: absolute;
  left: -140px;
  height: 1px;
  border-radius: 9999px;
  background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0) 0%,
      rgba(235, 248, 255, 0.7) 55%,
      rgba(255, 255, 255, 0.9) 100%
  );
  filter: blur(0.4px);
  animation: gustSweep linear infinite;
  will-change: transform, opacity;
}

.wind-gusts-strong .wind-gust {
  height: 2px;
  background: linear-gradient(
      90deg,
      rgba(255, 255, 255, 0) 0%,
      rgba(224, 247, 250, 0.8) 50%,
      rgba(255, 255, 255, 0.95) 100%
  );
}

@keyframes gustSweep {
  0% {
    transform: translate3d(0, 0, 0) scaleX(0.7);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  50% {
    transform: translate3d(190px, 0, 0) scaleX(1.15);
  }
  85% {
    opacity: 1;
  }
  100% {
    transform: translate3d(380px, 0, 0) scaleX(0.8);
    opacity: 0;
  }
}

/* 🍃 Листья (картинки) */
.leaves-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: hidden;
}

.leaf-img {
  position: absolute;
  left: calc(50% - var(--leaf-dir, -1) * 210px);
  object-fit: contain;
  user-select: none;
  pointer-events: none;
  animation: leafDrift linear forwards;
  will-change: transform, opacity;
}

@keyframes leafDrift {
  0% {
    transform: translate3d(0, 0, 0) rotate(-15deg);
    opacity: 0;
  }
  12% {
    opacity: 1;
  }
  50% {
    transform: translate3d(calc(var(--leaf-dir, -1) * 190px), 28px, 0) rotate(135deg);
  }
  88% {
    opacity: 1;
  }
  100% {
    transform: translate3d(calc(var(--leaf-dir, -1) * 380px), 56px, 0) rotate(275deg);
    opacity: 0;
  }
}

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
  filter: blur(0.6px);
  box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
  animation: fallSnow linear infinite;
  will-change: transform;
}

.snow-intensity-heavy .snowflake {
  filter: blur(0.4px);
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

.rain-intensity-light .raindrop {
  height: 10px;
  width: 1px;
}

.rain-intensity-heavy .raindrop {
  height: 22px;
  width: 2px;
}

@keyframes fallRain {
  0% { transform: translateY(0) rotate(10deg); }
  100% { transform: translateY(300px) rotate(10deg); }
}

/* 🧊 Стили града (квадратные градины) */
.hailstone {
  position: absolute;
  top: -12px;
  border-radius: 0;
  background: linear-gradient(
      135deg,
      #ffffff 0%,
      #bae6fd 55%,
      #7dd3fc 100%
  );
  border: 1px solid rgba(255, 255, 255, 0.9);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.35);
  animation: fallHail linear infinite;
  will-change: transform;
}

@keyframes fallHail {
  0% {
    transform: translate3d(0, -12px, 0) scale(0.95);
  }
  85% {
    transform: translate3d(6px, 260px, 0) scale(1.05);
  }
  100% {
    transform: translate3d(8px, 290px, 0) scale(0.85);
  }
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


