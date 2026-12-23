<script setup>
import {computed, watch, onBeforeUnmount, ref} from "vue";
import {
  weatherData,
  weatherLoading,
  getDayPhotos,
  formatTemp,
  currentTemp,
  fetchWeather,
  setWindUnit, windUnit, setTempUnit, tempUnit, formatWindSpeed, weatherDescription, formatWindWithDirection
} from "@/scripts/weather.js";
import i18n from "@/scripts/locales/i18n.js";

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["update:modelValue", "close"]);

const isRu = computed(() => {
  const loc = i18n?.global?.locale?.value || "en";
  return String(loc).toLowerCase().startsWith("ru");
});

const isNight = computed(() => {
  if (typeof weatherData.value?.flags?.isNight === "boolean") {
    return weatherData.value.flags.isNight;
  }
  return weatherData.value?.is_day === 0;
});

const modalThemeClasses = computed(() =>
    isNight.value
        ? "bg-gradient-to-b from-slate-950 via-indigo-950 to-slate-900 border-indigo-400/20 text-white"
        : "bg-gradient-to-b from-sky-100 via-sky-200 to-blue-100 border-sky-400/40 text-slate-900"
);

const headerClasses = computed(() =>
    isNight.value
        ? "border-white/10 bg-white/[0.03]"
        : "border-sky-900/10 bg-white/45"
);

const dayCardClasses = computed(() =>
    isNight.value
        ? "bg-white/[0.05] hover:bg-white/[0.09] border-white/10"
        : "bg-white/65 hover:bg-white/85 border-sky-900/10 shadow-sm"
);

const forecastDays = computed(() => {
  const list = weatherData.value?.forecast;
  return Array.isArray(list) ? list.slice(0, 10) : [];
});

function resetFlippedDays() {
  if (flippedDays.value.size > 0) {
    flippedDays.value = new Set();
  }
}

function closeModal() {
  resetFlippedDays();
  emit("update:modelValue", false);
  emit("close");
}

function handleRefreshWeather() {
  fetchWeather();
}

function getCardWind(day, index = -1) {
  const w = weatherData.value;
  const speed = index === 0
      ? Number(w?.wind_speed ?? day?.wind_speed_max ?? day?.wind_speed)
      : Number(day?.wind_speed_max ?? day?.wind_speed);
  return formatWindSpeed(speed, isRu.value);
}

function getMaxWind(day) {
  let maxVal = Number(day?.wind_speed_max);
  if (!Number.isFinite(maxVal)) {
    const hours = getHours24h(day);
    const speeds = hours
        .map((h) => Number(h?.wind))
        .filter((v) => Number.isFinite(v));
    if (speeds.length > 0) {
      maxVal = Math.max(...speeds);
    }
  }
  return formatWindSpeed(maxVal, isRu.value);
}

function getCardPrecip(day, index = -1) {
  const w = weatherData.value;
  const precip = index === 0
      ? Number(w?.precipitation_probability ?? day?.precipitation_probability)
      : Number(day?.precipitation_probability);
  return Number.isFinite(precip) ? Math.round(precip) : null;
}

function getCardHumidity(day, index = -1) {
  const w = weatherData.value;
  const humidity = index === 0
      ? Number(w?.humidity ?? day?.humidity)
      : Number(day?.humidity);
  return Number.isFinite(humidity) ? Math.round(humidity) : null;
}

function getPhotoAlt(photo) {
  return isRu.value
      ? (photo?.altRu || photo?.altEn || photo?.id || "")
      : (photo?.altEn || photo?.altRu || photo?.id || "");
}

function onKeyDown(e) {
  if (e.key === "Escape" && props.modelValue) {
    closeModal();
  }
}

function getMaxWindWithDir(day) {
  let maxVal = Number(day?.wind_speed_max);
  let dir = day?.wind_direction;

  if (!Number.isFinite(maxVal)) {
    const hours = getHours24h(day);
    const valid = hours.filter((h) => Number.isFinite(Number(h?.wind)));
    if (valid.length > 0) {
      const peak = valid.reduce((best, cur) => (Number(cur.wind) > Number(best.wind) ? cur : best));
      maxVal = Number(peak.wind);
      dir = peak.wind_direction ?? dir;
    }
  }

  return formatWindWithDirection(maxVal, dir, isRu.value);
}

watch(
    () => props.modelValue,
    (open) => {
      if (open) {
        window.addEventListener("keydown", onKeyDown);
      } else {
        window.removeEventListener("keydown", onKeyDown);
      }
    },
    {immediate: true}
);

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onKeyDown);
});

const currentFeelsLike = computed(() => {
  const val = Number(weatherData.value?.feels_like);
  return Number.isFinite(val) ? formatTemp(val) : null;
});

function formatDayFeelsLike(day, index = -1) {
  if (index === 0 && currentFeelsLike.value) {
    return currentFeelsLike.value;
  }
  const val = Number(day?.apparent_temperature_max ?? day?.apparent_temperature_min);
  return Number.isFinite(val) ? formatTemp(val) : null;
}

const flippedDays = ref(new Set());

function getDayKey(day, index) {
  return day?.date || String(index);
}

function isDayFlipped(day, index) {
  return flippedDays.value.has(getDayKey(day, index));
}

function toggleFlipDay(day, index) {
  const key = getDayKey(day, index);
  const next = new Set(flippedDays.value);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  flippedDays.value = next;
}

function getHours24h(day) {
  const list = Array.isArray(day?.hourly_24h)
      ? day.hourly_24h
      : Array.isArray(day?.hourly_12h)
          ? day.hourly_12h
          : [];
  return list.slice(0, 24);
}

function formatHourLabel(item) {
  const startHour = Number(item?.hour);
  if (!Number.isFinite(startHour)) return item?.label || "—";
  const h = String(((startHour % 24) + 24) % 24).padStart(2, "0");
  return `${h}:00`;
}

function isCurrentSlot(dayIndex, hourIndex) {
  return dayIndex === 0 && hourIndex === 0;
}

function getSlotHourLabel(item, dayIndex, hourIndex) {
  if (isCurrentSlot(dayIndex, hourIndex)) {
    return isRu.value ? "Сейчас" : "Now";
  }
  return formatHourLabel(item);
}

function getSlotTemp(item, dayIndex, hourIndex) {
  if (isCurrentSlot(dayIndex, hourIndex) && currentTemp.value) {
    return currentTemp.value;
  }
  return Number.isFinite(Number(item?.temp)) ? formatTemp(item.temp) : "—";
}

function getSlotWind(item, dayIndex, hourIndex) {
  if (isCurrentSlot(dayIndex, hourIndex)) {
    const nowWind = Number(weatherData.value?.wind_speed);
    if (Number.isFinite(nowWind)) {
      return formatWindSpeed(nowWind, isRu.value) ?? "—";
    }
  }
  return formatWindSpeed(item?.wind, isRu.value) ?? "—";
}

function getSlotPrecip(item, dayIndex, hourIndex) {
  if (isCurrentSlot(dayIndex, hourIndex)) {
    const nowPrecip = Number(weatherData.value?.precipitation_probability);
    if (Number.isFinite(nowPrecip)) {
      return `${Math.round(nowPrecip)}%`;
    }
  }
  return Number.isFinite(Number(item?.precip)) ? `${Math.round(Number(item.precip))}%` : "—";
}

function getSlotHumidity(item, dayIndex, hourIndex) {
  if (isCurrentSlot(dayIndex, hourIndex)) {
    const nowHumidity = Number(weatherData.value?.humidity);
    if (Number.isFinite(nowHumidity)) {
      return `${Math.round(nowHumidity)}%`;
    }
  }
  return Number.isFinite(Number(item?.humidity)) ? `${Math.round(Number(item.humidity))}%` : "—";
}

</script>

<template>
  <Teleport to="body">
    <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-150 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
    >
      <div
          v-if="modelValue"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-3"
          @click.self="closeModal"
      >
        <div
            class="w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[85vh] transition-colors duration-500"
            :class="modalThemeClasses"
            role="dialog"
            aria-modal="true"
        >
          <!-- Шапка -->
          <div
              class="flex items-center justify-between px-4 py-3 border-b transition-colors duration-500"
              :class="headerClasses"
          >
            <div class="min-w-0">
              <h2 class="text-sm font-bold tracking-wide truncate">
                {{ isRu ? "Прогноз на 10 дней" : "10-Day Forecast" }}
              </h2>
              <div
                  v-if="weatherData?.locationLabel || currentTemp || currentFeelsLike"
                  class="text-[12px] truncate transition-colors duration-500"
                  :class="isNight ? 'text-indigo-200/70' : 'text-sky-900/70'"
              >
                <div class="flex items-center gap-1 ">
                  <img class="w-3" src="/gamePlay/location.webp" alt="">
                  <span v-if="weatherData?.locationLabel"> {{ weatherData.locationLabel }}</span>
                </div>

                <span v-if="currentTemp">{{ currentTemp }}</span>

                <span v-if="(weatherData?.locationLabel || currentTemp) && currentFeelsLike"> / </span>
                <span v-if="currentFeelsLike">
                  {{ isRu ? `Ощущается как ${currentFeelsLike}` : `feels like ${currentFeelsLike}` }}
                </span>
                <div
                    v-if="weatherDescription"
                    class="text-[11px] font-medium"
                    :class="isNight ? 'text-sky-200/85' : 'text-sky-900/85'"
                >
                  {{ weatherDescription }}
                </div>
              </div>
            </div>

            <div class="flex flex-col items-end gap-1.5 shrink-0">

              <div class="flex items-center gap-1 shrink-0">
                <button
                    type="button"
                    class="w-7 h-7 rounded-lg active:scale-95 flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                    :class="
                    isNight
                      ? 'bg-white/10 hover:bg-white/20 text-neutral-200'
                      : 'bg-sky-900/10 hover:bg-sky-900/20 text-slate-800'
                  "
                    :disabled="weatherLoading"
                    :title="isRu ? 'Обновить погоду' : 'Refresh weather'"
                    :aria-label="isRu ? 'Обновить погоду' : 'Refresh weather'"
                    @click="handleRefreshWeather"
                >
                  <span :class="weatherLoading ? 'animate-spin inline-block' : ''">↻</span>
                </button>

                <button
                    type="button"
                    class="w-7 h-7 rounded-lg active:scale-95 flex items-center justify-center transition cursor-pointer"
                    :class="
                    isNight
                      ? 'bg-white/10 hover:bg-white/20 text-neutral-200'
                      : 'bg-sky-900/10 hover:bg-sky-900/20 text-slate-800'
                  "
                    :aria-label="isRu ? 'Закрыть' : 'Close'"
                    @click="closeModal"
                >
                  ✕
                </button>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                    type="button"
                    class="px-2 h-7 rounded-lg text-[11px] font-mono font-bold active:scale-95 transition cursor-pointer"
                    :class="
        isNight
          ? 'bg-white/10 hover:bg-white/20 text-neutral-200'
          : 'bg-sky-900/10 hover:bg-sky-900/20 text-slate-800'
      "
                    @click="setTempUnit(tempUnit === 'c' ? 'f' : 'c')"
                >
                  {{ tempUnit === "c" ? "°C" : "°F" }}
                </button>

                <button
                    type="button"
                    class="px-2 h-7 rounded-lg text-[11px] font-mono font-bold active:scale-95 transition cursor-pointer"
                    :class="
        isNight
          ? 'bg-white/10 hover:bg-white/20 text-neutral-200'
          : 'bg-sky-900/10 hover:bg-sky-900/20 text-slate-800'
      "
                    @click="setWindUnit(windUnit === 'kmh' ? 'ms' : 'kmh')"
                >
                  {{ windUnit === "kmh" ? (isRu ? "км/ч" : "km/h") : (isRu ? "м/с" : "m/s") }}
                </button>
              </div>

            </div>
          </div>

          <!-- Список дней -->
          <div class="p-3 overflow-y-auto space-y-2">
            <div
                v-if="weatherLoading && forecastDays.length === 0"
                class="py-8 text-center text-xs"
                :class="isNight ? 'text-indigo-200/70' : 'text-sky-900/70'"
            >
              {{ isRu ? "Загружаем прогноз..." : "Loading forecast..." }}
            </div>

            <div
                v-else-if="forecastDays.length === 0"
                class="py-8 text-center text-xs"
                :class="isNight ? 'text-indigo-200/70' : 'text-sky-900/70'"
            >
              {{ isRu ? "Нет данных прогноза на 10 дней" : "No 10-day forecast data available" }}
            </div>

            <div
                v-for="(day, index) in forecastDays"
                :key="day.date || index"
                class="rounded-xl border overflow-hidden cursor-pointer select-none transition-colors duration-500"
                :class="dayCardClasses"
                @click="toggleFlipDay(day, index)"
            >
              <!-- ЛИЦЕВАЯ СТОРОНА -->
              <div
                  class="relative flex items-center justify-between gap-2.5 px-3 py-2 pt-4 transition-transform duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  :style="{
                    transform: isDayFlipped(day, index) ? 'rotateX(12deg) scale(0.99)' : 'rotateX(0deg) scale(1)',
                  }"
              >
                <!-- Значок доступности раскрытия в 24-часовой вид -->
                <span
                    class="absolute top-1.5 left-2 text-[12px] leading-none pointer-events-none select-none font-medium"
                    :class="isNight ? 'text-indigo-200/50' : 'text-slate-500/70'"
                    aria-hidden="true"
                >
                  {{ isDayFlipped(day, index) ? "▲" : "▼" }}
                </span>

                <!-- День недели и дата -->
                <div class="w-20 shrink-0 leading-tight">
                  <div class="text-xs font-bold">
                    {{ index === 0 ? (isRu ? "Сегодня" : "Today") : day.weekdayShort }}
                  </div>
                  <div
                      class="text-[11px] transition-colors duration-500"
                      :class="isNight ? 'text-indigo-200/65' : 'text-slate-600'"
                  >
                    {{ day.shortDate }}
                  </div>
                </div>

                <!-- Массив фото под условия дня -->
                <div class="flex items-center justify-center flex-wrap gap-1 min-w-0 flex-1">
                  <img
                      v-for="(photo, pIdx) in getDayPhotos(day)"
                      :key="photo.id || pIdx"
                      :src="photo.src"
                      :alt="getPhotoAlt(photo)"
                      class="w-8 h-8 rounded-md object-cover border shrink-0"
                      :class="isNight ? 'border-white/15 bg-white/10' : 'border-sky-900/15 bg-white/70'"
                  />
                </div>

                <!-- Температура, ветер, осадки и влажность -->
                <div class="text-right leading-tight shrink-0 min-w-[68px]">
                  <span v-show="index === 0" class="flex justify-center font-mono"
                        :class="isNight ? 'text-emerald-300' : 'text-emerald-700'">{{ currentTemp }}</span>
                  <div
                      v-if="formatDayFeelsLike(day, index)"
                      v-show="index === 0"
                      class="text-[10px] transition-colors duration-500"
                      :class="isNight ? 'text-indigo-200/65' : 'text-slate-600'"
                  >
                    {{
                      isRu ? `Ощущается как ${formatDayFeelsLike(day, index)}` : `Feels like ${formatDayFeelsLike(day, index)}`
                    }}
                  </div>
                  <div
                      class="text-[11px] font-mono font-bold transition-colors duration-500"
                      :class="isNight ? 'text-indigo-200/65' : 'text-slate-600'"
                  >
                    ↑{{ formatTemp(day.temp_max) }}
                    <span
                        class="font-normal"
                        :class="isNight ? 'text-indigo-200/65' : 'text-slate-600'"
                    >
                      / ↓{{ formatTemp(day.temp_min) }}
                    </span>
                  </div>

                  <div
                      class="text-[10px] font-mono  flex flex-col items-end gap-0.5 mt-0.5 transition-colors duration-500"
                      :class="isNight ? 'text-indigo-200/75' : 'text-slate-700'"
                  >
                    <div class="flex items-center justify-end gap-2">
                      <div v-if="getCardWind(day, index)" class="flex gap-1 items-center">
                        <img class="w-3" src="/weather/wind_icon.webp" alt="">
                        <span>{{ getCardWind(day, index) }}</span>
                      </div>

                      <div
                          v-if="getCardPrecip(day, index) !== null"
                          class="flex gap-1 items-center"
                      >
                        <img class="w-3" src="/weather/rain_icon.webp" alt="">
                        <span :class="isNight ? 'text-sky-300' : 'text-sky-700 font-semibold'">
                          {{ getCardPrecip(day, index) }}%
                        </span>
                      </div>
                    </div>

                    <div
                        v-if="getCardHumidity(day, index) !== null"
                        class="w-full flex gap-1 items-center justify-center"
                        :title="isRu ? 'Влажность' : 'Humidity'"
                    >
                      <img class="w-3" src="/weather/humidity_icon.webp" alt="">
                      <span>{{ getCardHumidity(day, index) }}%</span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- ПЛАВНО РАСКРЫВАЮЩАЯСЯ ПОЧАСОВАЯ ПАНЕЛЬ НА 24 ЧАСА -->
              <div
                  class="transition-all duration-450 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden"
                  :style="{
                    maxHeight: isDayFlipped(day, index) ? '255px' : '0px',
                    opacity: isDayFlipped(day, index) ? 1 : 0,
                  }"
              >
                <div
                    class="px-2.5 pb-2.5 pt-2 border-t flex flex-col gap-1.5"
                    :class="isNight ? 'border-white/10' : 'border-sky-900/10'"
                >
                  <div class="flex items-center justify-between text-[10px] leading-none">
                <span v-if="getMaxWindWithDir(day)" class="font-bold flex items-center gap-1">
                  <img class="w-3 h-3" src="/weather/wind_icon.webp" alt="">
                  <span>
                    {{ isRu ? `Макс. ветер: ${getMaxWindWithDir(day)}` : `Max wind: ${getMaxWindWithDir(day)}` }}
                  </span>
                </span>
                  </div>


                  <div
                      v-if="getHours24h(day).length > 0"
                      class="flex items-stretch gap-1.5 overflow-x-auto pb-1"
                      @click.stop
                  >
                    <div
                        v-for="(h, hIdx) in getHours24h(day)"
                        :key="`${day.date}-${h.hour}-${hIdx}`"
                        class="w-[74px] shrink-0 rounded-lg px-1.5 py-1.5 flex flex-col items-center gap-1 text-[10px] font-mono leading-tight"
                        :class="isNight ? 'bg-white/[0.05]' : 'bg-white/65'"
                    >
                      <!-- Час -->
                      <div
                          class="text-[10px] font-sans font-bold"
                          :class="isNight ? 'text-indigo-100' : 'text-slate-800'"
                      >
                        {{ getSlotHourLabel(h, index, hIdx) }}
                      </div>

                      <!-- Температура -->
                      <div class="w-full flex flex-col items-center border-t pt-1"
                           :class="isNight ? 'border-white/10' : 'border-sky-900/10'">
                        <div class="text-[8.5px] opacity-75">
                          {{ isRu ? "Темп." : "Temp." }}
                        </div>
                        <div
                            class="font-bold text-[10px]"
                            :class="isNight ? 'text-emerald-300' : 'text-emerald-700'"
                        >
                          {{ getSlotTemp(h, index, hIdx) }}
                        </div>
                      </div>

                      <!-- Ветер -->
                      <div class="w-full flex flex-col items-center border-t pt-1"
                           :class="isNight ? 'border-white/10' : 'border-sky-900/10'">
                        <div class="flex items-center gap-0.5 text-[8.5px] opacity-75">
                          <img class="w-2.5 h-2.5" src="/weather/wind_icon.webp" alt="">
                          <span>{{ isRu ? "Ветер" : "Wind" }}</span>
                        </div>
                        <div class="font-bold text-[10px]">
                          {{ getSlotWind(h, index, hIdx) }}
                        </div>
                      </div>

                      <!-- Осадки -->
                      <div class="w-full flex flex-col items-center border-t pt-1"
                           :class="isNight ? 'border-white/10' : 'border-sky-900/10'">
                        <div class="flex items-center gap-0.5 text-[8.5px] opacity-75">
                          <img class="w-2.5 h-2.5" src="/weather/rain_icon.webp" alt="">
                          <span>{{ isRu ? "Осадки" : "Rain" }}</span>
                        </div>
                        <div
                            class="font-bold text-[10px]"
                            :class="isNight ? 'text-sky-300' : 'text-sky-700'"
                        >
                          {{ getSlotPrecip(h, index, hIdx) }}
                        </div>
                      </div>

                      <!-- Влажность -->
                      <div class="w-full flex flex-col items-center border-t pt-1"
                           :class="isNight ? 'border-white/10' : 'border-sky-900/10'">
                        <div class="flex items-center gap-0.5 text-[8.5px] opacity-75">
                          <img class="w-2.5 h-2.5" src="/weather/humidity_icon.webp" alt="">
                          <span>{{ isRu ? "Влажн." : "Humid." }}</span>
                        </div>
                        <div
                            class="font-bold text-[10px]"
                            :class="isNight ? 'text-indigo-200' : 'text-indigo-700'"
                        >
                          {{ getSlotHumidity(h, index, hIdx) }}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                      v-else
                      class="py-3 text-center text-[10px]"
                      :class="isNight ? 'text-indigo-200/65' : 'text-slate-600'"
                  >
                    {{ isRu ? "Нет почасовых данных за 24ч" : "No 24h hourly data" }}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>