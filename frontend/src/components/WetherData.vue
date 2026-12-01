<script setup>
import {getDayAndMonth, weatherData} from "@/scripts/weather.js";
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from "vue";
import {gameData, scale} from "@/scripts/useGameStore.js";
import i18n from "@/scripts/locales/i18n.js";

const isLocOverflowing = ref(false);
const weatherViewportRef = ref(null);
const weatherContentRef = ref(null);
const isWeatherOverflowing = ref(false);

const activeDateParts = computed(() => {
  const lang = gameData.language || i18n.global.locale.value || "en";
  return getDayAndMonth(new Date(), lang);
});

const activeLocationLabel = computed(() => {
  const _locale = i18n.global.locale.value;
  const _storeLang = gameData.language;
  const data = weatherData.value;
  if (!data) return "";

  const rawLang = _storeLang || _locale || "en";
  const lang = rawLang.startsWith("ru") ? "ru" : "en";

  if (data.placesByLang?.[lang]) {
    return data.placesByLang[lang];
  }

  if (data.region) {
    try {
      const placeMap = JSON.parse(localStorage.getItem("pet_weather_place_v1") || "{}");
      const key = `${data.region.lat},${data.region.lon}:${lang}`;
      if (placeMap[key]) return placeMap[key];
    } catch {}
  }

  return data.locationLabel || data.placeName || "";
});

async function checkWeatherOverflow() {
  await nextTick();
  const viewport = weatherViewportRef.value;
  const content = weatherContentRef.value;
  if (!viewport || !content) {
    isWeatherOverflowing.value = false;
    return;
  }
  isWeatherOverflowing.value = content.scrollWidth > viewport.clientWidth + 1;
}

watch(
    [
      activeLocationLabel,
      () => activeDateParts.value?.weekdayDayMonth,
      () => weatherData.value?.temperature,
      () => weatherData.value?.wind_speed,
      scale,
    ],
    () => {
      checkWeatherOverflow();
    }
);

onMounted(() => {
  checkWeatherOverflow();
  window.addEventListener("resize", checkWeatherOverflow);
});

onBeforeUnmount(() => {
  window.removeEventListener("resize", checkWeatherOverflow);
});
</script>

<template>
  <div
      v-if="weatherData"
      class="w-20 flex border-7 border-white flex-col gap-1.5 px-0.5 py-1 rounded-[3px] bg-emerald-500/35 text-emerald-950 shadow-[0_0_0px_rgba(52,211,153,0.65),inset_0_0_0px_rgba(167,243,208,0.6)] backdrop-blur-[1px]"
  >
    <div ref="weatherViewportRef" class="w-full overflow-hidden whitespace-nowrap">
      <div
          ref="weatherContentRef"
          class="flex items-center"
          :class="isWeatherOverflowing ? 'widget-marquee-track w-max' : 'justify-center w-full'"
      >
        <!-- Основной блок данных -->
        <div
            class="flex flex-col items-center gap-1.5 shrink-0"
            :class="{ 'pr-5': isWeatherOverflowing }"
        >
          <div class="flex items-center justify-center gap-1">
            <span v-if="activeLocationLabel" class="text-[8.5px] leading-none text-black text-center">
              {{ activeLocationLabel }}
            </span>
            <div v-if="activeLocationLabel" class="h-2 w-[1px] bg-black shrink-0"></div>
            <span class="text-[8.5px] leading-none text-black text-center">
              {{ activeDateParts.weekdayDayMonth }}
            </span>
          </div>

          <div class="h-[1px] w-full bg-black"></div>

          <div class="flex items-center justify-center gap-1">
            <span class="text-[9.5px] leading-none text-black text-center">
              {{
                Number.isFinite(Number(weatherData?.temperature))
                    ? Math.round(Number(weatherData.temperature)) + ' °C'
                    : ''
              }}
            </span>

            <div class="h-2 w-[1px] bg-black shrink-0"></div>

            <span class="text-[9px] leading-none text-black text-center">
              {{
                Number.isFinite(Number(weatherData?.wind_speed))
                    ? Math.round(Number(weatherData.wind_speed)) + ' ' + $t("geo.kph")
                    : ''
              }}
            </span>
          </div>
        </div>

        <!-- Дубликат для бесшовной круговой прокрутки, когда данные не влезают -->
        <div
            v-if="isWeatherOverflowing"
            aria-hidden="true"
            class="flex flex-col items-center gap-1.5 shrink-0 pr-5"
        >
          <div class="flex items-center justify-center gap-1">
            <span v-if="activeLocationLabel" class="text-[8.5px] leading-none text-black text-center">
              {{ activeLocationLabel }}
            </span>
            <div v-if="activeLocationLabel" class="h-2 w-[1px] bg-black shrink-0"></div>
            <span class="text-[8.5px] leading-none text-black text-center">
              {{ activeDateParts.weekdayDayMonth }}
            </span>
          </div>

          <div class="h-[1px] w-full bg-black"></div>

          <div class="flex items-center justify-center gap-1">
            <span class="text-[9.5px] leading-none text-black text-center">
              {{
                Number.isFinite(Number(weatherData?.temperature))
                    ? Math.round(Number(weatherData.temperature)) + ' °C'
                    : ''
              }}
            </span>

            <div class="h-2 w-[1px] bg-black shrink-0"></div>

            <span class="text-[9px] leading-none text-black text-center">
              {{
                Number.isFinite(Number(weatherData?.wind_speed))
                    ? Math.round(Number(weatherData.wind_speed)) + ' ' + $t("geo.kph")
                    : ''
              }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes widgetMarquee {
  0% {
    transform: translate3d(0, 0, 0);
  }
  100% {
    transform: translate3d(-50%, 0, 0);
  }
}

.widget-marquee-track {
  display: inline-flex;
  width: max-content;
  animation: widgetMarquee 7s linear infinite;
  will-change: transform;
}
</style>
