<script setup>
import {formatTemp, formatWindSpeed, getDayAndMonth, tempUnit, weatherData, windUnit} from "@/scripts/weather.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from "vue";
import {gameData, scale, location} from "@/scripts/useGameStore.js";
import i18n from "@/scripts/locales/i18n.js";

const weatherViewportRef = ref(null);
const weatherContentRef = ref(null);
const isWeatherOverflowing = ref(false);
const marqueeDurationSec = ref(14);
let lastMeasuredWidth = 0;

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
    } catch {
    }
  }

  return data.locationLabel || data.placeName || "";
});

async function checkWeatherOverflow() {
  await nextTick();
  requestAnimationFrame(() => {
    const viewport = weatherViewportRef.value;
    const content = weatherContentRef.value;
    if (!viewport || !content) {
      isWeatherOverflowing.value = false;
      lastMeasuredWidth = 0;
      return;
    }

    const firstItem = content.firstElementChild;
    const currentScale = Number(scale.value) || 1;
    const viewportWidth = viewport.getBoundingClientRect().width / currentScale;
    const itemWidth = firstItem
        ? firstItem.getBoundingClientRect().width / currentScale
        : 0;

    // Учитываем правый отступ pr-5 (20px), который есть у элемента при переполнении
    const effectiveWidth = itemWidth;
    const overflowing = effectiveWidth > viewportWidth + 1;
    isWeatherOverflowing.value = overflowing;

    // Обновляем длительность только если ширина реально изменилась больше чем на 4px,
    // чтобы анимация не дёргалась от мелких пересчётов
    if (overflowing && Math.abs(effectiveWidth - lastMeasuredWidth) > 4) {
      lastMeasuredWidth = effectiveWidth;
      marqueeDurationSec.value = Math.max(8, Math.round((effectiveWidth / 22) * 10) / 10);
    } else if (!overflowing) {
      lastMeasuredWidth = 0;
    }
  });
}

watch(
    [
      activeLocationLabel,
      () => activeDateParts.value?.weekdayDayMonth,
      () => weatherData.value?.temperature,
      () => weatherData.value?.wind_speed,
      () => weatherData.value?.humidity,
      () => weatherData.value?.precipitation_probability,
      () => tempUnit.value,
      () => windUnit.value,
      () => location.value,
      scale,
    ],
    () => {
      checkWeatherOverflow();
    },
    {immediate: true}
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
      v-if="location === 'home' || location === 'food' || location === 'bedroom'"
      class="absolute -top-3 left-10 z-0 overflow-hidden leading-none font-bold pointer-events-none transition-all duration-500"
  >
    <div class="relative inline-flex flex-col items-center airship-bob">
      <img
          :src="`/gamePlay/airship.webp?v=${APP_VERSION}`"
          alt="Airship"
          class="w-27 max-w-none h-auto object-contain select-none sleep-fade-filter"
          :class="gameData.sleep ? 'brightness-30' : 'brightness-100'"
      />

      <div

          class="absolute w-20 h-7.5 text-[12px] left-3 top-7 text-orange-400 flex border-4 border-gray-400 flex-col justify-center gap-1.5 px-0.5 py-1 rounded-[3px] bg-black shadow-[0_0_0px_rgba(52,211,153,0.65),inset_0_0_0px_rgba(167,243,208,0.6)] backdrop-blur-[1px]"
      >
        <div v-if="weatherData" ref="weatherViewportRef" class="w-full overflow-hidden whitespace-nowrap">
          <div
              ref="weatherContentRef"
              :class="isWeatherOverflowing ? 'widget-marquee-track' : 'flex items-center justify-center w-full'"
              :style="isWeatherOverflowing ? { animationDuration: `${marqueeDurationSec}s` } : null"
          >
            <!-- Блок 1 -->
            <div
                class="inline-flex items-center gap-1.5 shrink-0"
                :class="{ 'pr-5': isWeatherOverflowing }"
            >
              <span v-if="activeLocationLabel" class="leading-none text-center">
                {{ activeLocationLabel }}
              </span>
              <div v-if="activeLocationLabel" class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
              <span class="leading-none text-center">
                {{ activeDateParts.weekdayDayMonth }}
              </span>
              <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
              <span class="leading-none text-center">
  {{
                  Number.isFinite(Number(weatherData?.temperature))
                      ? formatTemp(weatherData.temperature)
                      : ''
                }}
</span>
              <span class="leading-none text-center">
  {{
                  Number.isFinite(Number(weatherData?.feels_like))
                      ? $t("weather.feels_like") + ' ' + formatTemp(weatherData.feels_like)
                      : ''
                }}
</span>
              <template
                  v-if="formatWindSpeed(weatherData?.wind_speed, activeLocationLabel ? true : false) || Number.isFinite(Number(weatherData?.wind_speed))">
                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
                <span class="leading-none text-center">
    {{
                    $t("geo.wind") + ' ' + (formatWindSpeed(weatherData.wind_speed, (gameData.language || i18n.global.locale.value || 'en').startsWith('ru')) || '')
                  }}
  </span>
              </template>
              <!--              <template v-if="Number.isFinite(Number(weatherData?.precipitation_probability))">-->
              <!--                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>-->
              <!--                <span class="leading-none text-center">-->
              <!--                  {{ $t("geo.precip") + ' ' + Math.round(Number(weatherData.precipitation_probability)) + "%" }}-->
              <!--                </span>-->
              <!--              </template>-->
              <!--              <template v-if="Number.isFinite(Number(weatherData?.humidity))">-->
              <!--                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>-->
              <!--                <span class="leading-none text-center">-->
              <!--                  {{ $t("geo.humidity") + ' ' + Math.round(Number(weatherData.humidity)) + "%" }}-->
              <!--                </span>-->
              <!--                -->
              <!--              </template>-->
            </div>

            <!-- Блок 2 (точный дубликат) -->
            <div
                v-if="isWeatherOverflowing"
                aria-hidden="true"
                class="inline-flex items-center gap-1.5 shrink-0 pr-5"
            >
              <span v-if="activeLocationLabel" class="leading-none text-center">
                {{ activeLocationLabel }}
              </span>
              <div v-if="activeLocationLabel" class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
              <span class="leading-none text-center">
                {{ activeDateParts.weekdayDayMonth }}
              </span>
              <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
              <span class="leading-none text-center">
  {{
                  Number.isFinite(Number(weatherData?.temperature))
                      ? formatTemp(weatherData.temperature)
                      : ''
                }}
</span>
              <span class="leading-none text-center">
  {{
                  Number.isFinite(Number(weatherData?.feels_like))
                      ? $t("weather.feels_like") + ' ' + formatTemp(weatherData.feels_like)
                      : ''
                }}
</span>
              <template v-if="formatWindSpeed(weatherData?.wind_speed, activeLocationLabel ? true : false) || Number.isFinite(Number(weatherData?.wind_speed))">
                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>
                <span class="leading-none text-center">
    {{ $t("geo.wind") + ' ' + (formatWindSpeed(weatherData.wind_speed, (gameData.language || i18n.global.locale.value || 'en').startsWith('ru')) || '') }}
  </span>
              </template>
              <!--              <template v-if="Number.isFinite(Number(weatherData?.precipitation_probability))">-->
              <!--                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>-->
              <!--                <span class="leading-none text-center">-->
              <!--                  {{ $t("geo.precip") + ' ' + Math.round(Number(weatherData.precipitation_probability)) + "%" }}-->
              <!--                </span>-->
              <!--              </template>-->
              <!--              <template v-if="Number.isFinite(Number(weatherData?.humidity))">-->
              <!--                <div class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>-->
              <!--                <span class="leading-none text-center">-->
              <!--                  {{ $t("geo.humidity") + ' ' + Math.round(Number(weatherData.humidity)) + "%" }}-->
              <!--                </span>-->
              <!--                <div v-if="activeLocationLabel" class="h-2 w-[1px] bg-orange-400/60 shrink-0"></div>-->
              <!--                <span class="leading-none text-center">-->
              <!--                {{ activeDateParts.weekdayDayMonth }}-->
              <!--              </span>-->
              <!--              </template>-->
            </div>
          </div>
        </div>
        <div v-else class="w-full overflow-hidden whitespace-nowrap">
          <div class="widget-marquee-track">
            <span class="pr-6">{{ $t('geo.geo_modal_reason') }}</span>
            <span aria-hidden="true" class="pr-6">{{ $t('geo.geo_modal_reason') }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes airshipBob {
  0%, 100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(0, -6px, 0);
  }
}

.airship-bob {
  animation: airshipBob 3.6s ease-in-out infinite;
  will-change: transform;
}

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
  flex-wrap: nowrap;
  align-items: center;
  width: max-content;
  animation: widgetMarquee 14s linear infinite;
  will-change: transform;
}

.sleep-fade-filter {
  transition: filter 1000ms ease-in-out;
  will-change: filter;
}
</style>