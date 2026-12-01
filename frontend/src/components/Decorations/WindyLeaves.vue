<script setup>
import { computed } from 'vue';
import { APP_VERSION } from "@/scripts/imageVersion.js";
import { weatherFlags } from "@/scripts/weather.js";
import { gameData } from "@/scripts/useGameStore.js";

const props = defineProps({
  location: {
    type: String,
    required: true
  }
});

const isStrongWind = computed(() => {
  return Boolean(weatherFlags.value.isStrongWind) || Number(weatherFlags.value.windLevel) >= 30;
});

const leafSrc = computed(() => {
  const season = gameData.season || 'spring';
  if (season === 'autumn') return `/location/leaves_autumn.webp?v=${APP_VERSION}`;
  return `/location/leaves_green.webp?v=${APP_VERSION}`;
});

// Анимация включается только при ветре; без ветра листья просто остаются на месте
const animationClass = computed(() => {
  if (!weatherFlags.value.isWindy) return '';
  return isStrongWind.value ? 'tilt-left-strong' : 'tilt-left-gentle';
});

// Листья всегда отображаются в разрешённых локациях независимо от наличия ветра
const shouldShow = computed(() => {
  const allowedLocations = ['home', 'food', 'bedroom'];
  return allowedLocations.includes(props.location);
});

const breezeLayers = [
  // Правая сторона
  { id: 1, tx: '15px', ty: '-4px', rot: -10, scale: 0.02, delay: '0s', originX: '50%', originY: '14%', opacity: 0.92 },
  { id: 2, tx: '10px', ty: '-1px', rot: 12, scale: 0.02, delay: '-1.1s', originX: '52%', originY: '16%', opacity: 0.84 },
  { id: 3, tx: '7px', ty: '5px', rot: -18, scale: 0.02, delay: '-2.3s', originX: '48%', originY: '12%', opacity: 0.8 },
  { id: 4, tx: '20px', ty: '3px', rot: 16, scale: 0.02, delay: '-0.6s', originX: '50%', originY: '15%', opacity: 0.86 },
  { id: 5, tx: '40px', ty: '3px', rot: 6, scale: 0.015, delay: '-1.8s', originX: '50%', originY: '12%', opacity: 0.78 },
  { id: 6, tx: '10px', ty: '35px', rot: -14, scale: 0.02, delay: '-2.7s', originX: '51%', originY: '14%', opacity: 0.82 },
  { id: 7, tx: '11px', ty: '40px', rot: 10, scale: 0.02, delay: '-0.9s', originX: '49%', originY: '16%', opacity: 0.76 },
  { id: 8, tx: '12px', ty: '-2px', rot: -8, scale: 0.02, delay: '-1.5s', originX: '50%', originY: '13%', opacity: 0.78 },
  { id: 9, tx: '9px', ty: '2px', rot: 14, scale: 0.02, delay: '-2.5s', originX: '52%', originY: '15%', opacity: 0.75 },
  { id: 10, tx: '18px', ty: '12px', rot: -12, scale: 0.018, delay: '-0.4s', originX: '49%', originY: '14%', opacity: 0.85 },
  { id: 11, tx: '26px', ty: '18px', rot: 8, scale: 0.022, delay: '-1.6s', originX: '51%', originY: '12%', opacity: 0.79 },
  { id: 12, tx: '6px', ty: '22px', rot: -16, scale: 0.016, delay: '-2.9s', originX: '50%', originY: '15%', opacity: 0.81 },
  { id: 13, tx: '32px', ty: '-3px', rot: 18, scale: 0.019, delay: '-0.8s', originX: '48%', originY: '13%', opacity: 0.77 },
  { id: 14, tx: '24px', ty: '28px', rot: -6, scale: 0.02, delay: '-2.1s', originX: '52%', originY: '14%', opacity: 0.83 },
  { id: 15, tx: '14px', ty: '42px', rot: 12, scale: 0.015, delay: '-1.3s', originX: '50%', originY: '16%', opacity: 0.74 },
  { id: 16, tx: '29px', ty: '8px', rot: -20, scale: 0.021, delay: '-2.6s', originX: '49%', originY: '12%', opacity: 0.8 },
  { id: 17, tx: '8px', ty: '-5px', rot: 4, scale: 0.017, delay: '-0.3s', originX: '51%', originY: '15%', opacity: 0.76 },
  { id: 18, tx: '36px', ty: '34px', rot: -11, scale: 0.019, delay: '-1.9s', originX: '50%', originY: '13%', opacity: 0.78 },

  // Левая сторона
  { id: 19, tx: '1px', ty: '1px', rot: -12, scale: 0.02, delay: '-0.5s', originX: '50%', originY: '14%', opacity: 0.9 },
  { id: 20, tx: '1px', ty: '-1px', rot: 14, scale: 0.018, delay: '-1.7s', originX: '48%', originY: '16%', opacity: 0.82 },
  { id: 21, tx: '1px', ty: '6px', rot: -16, scale: 0.021, delay: '-2.4s', originX: '52%', originY: '12%', opacity: 0.79 },
  { id: 22, tx: '-7px', ty: '3px', rot: 10, scale: 0.019, delay: '-0.9s', originX: '50%', originY: '15%', opacity: 0.85 },
  { id: 23, tx: '1px', ty: '4px', rot: -8, scale: 0.016, delay: '-2.0s', originX: '50%', originY: '12%', opacity: 0.77 },
  { id: 24, tx: '-7px', ty: '34px', rot: 16, scale: 0.02, delay: '-1.2s', originX: '51%', originY: '14%', opacity: 0.81 },
  { id: 25, tx: '1px', ty: '40px', rot: -14, scale: 0.018, delay: '-2.8s', originX: '49%', originY: '16%', opacity: 0.76 },
  { id: 26, tx: '1px', ty: '-3px', rot: 8, scale: 0.02, delay: '-0.2s', originX: '50%', originY: '13%', opacity: 0.8 },
  { id: 27, tx: '-7px', ty: '2px', rot: -19, scale: 0.017, delay: '-1.4s', originX: '52%', originY: '15%', opacity: 0.75 },
  { id: 28, tx: '1px', ty: '14px', rot: 12, scale: 0.022, delay: '-2.2s', originX: '49%', originY: '14%', opacity: 0.84 },
  { id: 29, tx: '1px', ty: '20px', rot: -10, scale: 0.016, delay: '-0.7s', originX: '51%', originY: '12%', opacity: 0.78 },
  { id: 30, tx: '1px', ty: '24px', rot: 18, scale: 0.019, delay: '-1.9s', originX: '50%', originY: '15%', opacity: 0.82 },
];

const visibleLayers = computed(() => {
  if (weatherFlags.value.isSnowCover) {
    return breezeLayers.filter((layer) => layer.id === 1 || layer.id === 22);
  }
  return breezeLayers;
});
</script>

<template>
  <Transition name="fade">
    <div
        v-if="shouldShow"
        class="absolute inset-0 z-10 w-full h-full pointer-events-none overflow-hidden transition-opacity duration-1000"
    >
      <img
          v-for="layer in visibleLayers"
          :key="layer.id"
          :src="leafSrc"
          :class="animationClass"
          :style="{
          opacity: layer.opacity,
          animationDelay: layer.delay,
          transformOrigin: `${layer.originX} ${layer.originY}`,
          '--tx': layer.tx,
          '--ty': layer.ty,
          '--rot': `${layer.rot}deg`,
          '--scale': layer.scale,
          transform: !animationClass
            ? `translate3d(${layer.tx}, ${layer.ty}, 0) rotate(${layer.rot}deg) scale(${layer.scale})`
            : undefined,
          willChange: 'transform'
        }"
          class="absolute top-0 right-0 w-[320px] h-[270px] object-contain select-none"
          alt="Breezy leaves"
      />
    </div>
  </Transition>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 1s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@keyframes leafTiltLeftGentle {
  0%, 100% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(var(--rot, 0deg)) scale(var(--scale, 0.02));
  }
  35% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(calc(var(--rot, 0deg) - 9deg)) scale(var(--scale, 0.02));
  }
  65% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(calc(var(--rot, 0deg) - 4deg)) scale(var(--scale, 0.02));
  }
}

@keyframes leafTiltLeftStrong {
  0%, 100% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(var(--rot, 0deg)) scale(var(--scale, 0.02));
  }
  28% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(calc(var(--rot, 0deg) - 20deg)) scale(var(--scale, 0.02));
  }
  52% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(calc(var(--rot, 0deg) - 7deg)) scale(var(--scale, 0.02));
  }
  76% {
    transform: translate3d(var(--tx, 0px), var(--ty, 0px), 0) rotate(calc(var(--rot, 0deg) - 12deg)) scale(var(--scale, 0.02));
  }
}

.tilt-left-gentle {
  animation: leafTiltLeftGentle 0.8s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}

.tilt-left-strong {
  animation: leafTiltLeftStrong 0.4s cubic-bezier(0.37, 0, 0.63, 1) infinite;
}
</style>