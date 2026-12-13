<script setup>
import PetMenu from "@/components/PetMenu.vue";
import PetFoam from "@/components/PetFoam.vue";
import PetShower from "@/components/PetShower.vue";
import {ref, onMounted, onUnmounted, watch, computed} from "vue"
import PetHeaderMenu from "@/components/PetHeaderMenu.vue";
import Status from "@/components/Status.vue";
import {initGameData} from "@/scripts/api.js";
import Poop from "@/components/Poop.vue";
import Nameplate from "@/components/Nameplate.vue";
import PetSideMenu from "@/components/PetSideMenu.vue";
import TutorialOverlay from "@/components/TutorialOverlay.vue";
import i18n from "@/scripts/locales/i18n.js";

import {
  gameData, blink, statusShower, statusFoam,
  location, tutorialStep, activeStatus, colorFoam, isTutorialCompleted,
  showStatus, scale, isShopOpen, isForecastOpen, isTapGameOpen
} from "@/scripts/useGameStore.js";
import {
  addCoin, comboClicks,
  comboMultiplier, handleMultiTouch,
  isComboAnimating, isUserLooking, pupilOffset, resetEyeLook,
  updateEyeLook
} from "@/scripts/actions.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";
import FortuneWheel from "@/components/FortuneWheel.vue";
import SunAndMoon from "@/components/Decorations/SunAndMoon.vue";
import Clouds from "@/components/Decorations/Clouds.vue";
import CoinsAndXP from "@/components/Decorations/CoinsAndXP.vue";
import Rain from "@/components/Decorations/Rain.vue";
import {addToCart} from "@/scripts/basket.js";
import {showerX, showerY} from "@/scripts/dragAndDrop.js";
import PetActivity from "@/components/PetActivity.vue";
import BouncingBall from "@/components/BouncingBall.vue";
import ShopModal from "@/components/ShopModal.vue";
import Character from "@/components/Character.vue";
import CharacterBedRoom from "@/components/CharacterBedRoom.vue";
import MoodModal from "@/components/moodModal.vue";
import {
  currentTemp,
  fetchWeather,
  geoPermissionState,
  geoSkipped, getDayAndMonth, hasSavedCoords,
  resetGeoSkip,
  skipGeo, syncCoordsFromBackend,
  weatherData,
  weatherFlags
} from "@/scripts/weather.js";
import WindyLeaves from "@/components/Decorations/WindyLeaves.vue";
import WetherData from "@/components/WetherData.vue";
import WeatherForecastModal from "@/components/WeatherForecastModal.vue";
import Thermostat from "@/components/Decorations/Thermostat.vue";
import TapDropMiniGame from "@/components/TapDropMiniGame.vue";

let blinkInterval = null
let lookInterval = null
let isDragging = false


const isPressButtonVisible = ref(true);
const pressButtonRef = ref(null);

function togglePressButton() {
  if (!isTapGameOpen.value) {
    isTapGameOpen.value = true;
  } else {
    isTapGameOpen.value = false;
  }
}

const isLoading = ref(true);

// === Адаптивное масштабирование под разные мобильные устройства ===
function handleTargetFocus({x, y, active}) {
  if (!active || x == null || y == null) {
    pupilOffset.value = {x: 0, y: 0};
    return;
  }

  // Центр персонажа на холсте 300x270
  const centerX = 150;
  const centerY = 135;
  const dx = x - centerX;
  const dy = y - centerY;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    pupilOffset.value = {x: 0, y: 0};
    return;
  }

  // Ограничиваем смещение зрачков, чтобы не вылезали за границы глазниц
  const maxOffset = 2;
  const nx = (dx / distance) * Math.min(Math.abs(dx) * 0.05, maxOffset);
  const ny = (dy / distance) * Math.min(Math.abs(dy) * 0.05, maxOffset);

  pupilOffset.value = {x: nx, y: ny};
}

const BASE_WIDTH = 320
const MOOD_COOLDOWN = 86400

function updateScale() {
  // Небольшие боковые отступы + safe-area через visualViewport если доступен
  const vw = window.visualViewport?.width || window.innerWidth
  const available = vw - 12 // небольшой запас слева/справа
  // Ограничиваем: не меньше 82% (узкие телефоны), не больше 128% (чтобы не расползалось на планшетах)
  const raw = available / BASE_WIDTH
  scale.value = Math.min(Math.max(raw, 0.82), 1.28)
}


const calculateComboProgress = (current, min, max) => {
  if (current <= min) return 0;
  if (current >= max) return 100;
  return ((current - min) / (max - min)) * 100;
};

const progressX2 = computed(() => calculateComboProgress(comboClicks.value, 0, 50));
const progressX3 = computed(() => calculateComboProgress(comboClicks.value, 50, 100));
const progressX5 = computed(() => calculateComboProgress(comboClicks.value, 100, 150));

const getClipInset = (progress) => {
  const maxFill = 15;
  const insetValue = 100 - (progress * (100 - maxFill) / 100);
  return `${insetValue}% 0 0 0`;
};

// Текущий множитель и его прогресс для отображения на холсте
const activeComboMeta = computed(() => {
  if (comboMultiplier.value >= 5 || comboClicks.value > 100) {
    return {
      src: `/gamePlay/x5_combo_icons.webp?v=${APP_VERSION}`,
      progress: progressX5.value,
      sizeClass: 'w-17 h-17'
    };
  }
  if (comboMultiplier.value >= 3 || comboClicks.value > 50) {
    return {
      src: `/gamePlay/x3_combo_icons.webp?v=${APP_VERSION}`,
      progress: progressX3.value,
      sizeClass: 'w-15 h-15'
    };
  }
  if (comboMultiplier.value >= 2 || comboClicks.value > 0) {
    return {
      src: `/gamePlay/x2_combo_icons.webp?v=${APP_VERSION}`,
      progress: progressX2.value,
      sizeClass: 'w-13 h-13'
    };
  }
  return {
    src: `/gamePlay/x1_combo_icons.webp?v=${APP_VERSION}`,
    progress: 100,
    sizeClass: 'w-14 h-14'
  };
});

const isComboUpgrading = ref(false)
let comboUpgradeTimer = null

const hasReachedMaxCombo = ref(false)

function triggerComboBurst() {
  isComboUpgrading.value = false
  requestAnimationFrame(() => {
    isComboUpgrading.value = true
    if (comboUpgradeTimer) clearTimeout(comboUpgradeTimer)
    comboUpgradeTimer = setTimeout(() => {
      isComboUpgrading.value = false
    }, 450)
  })
}

// 1. При смене множителя (x1 -> x2 -> x3 -> x5)
watch(
    () => activeComboMeta.value.src,
    (newSrc, oldSrc) => {
      if (!oldSrc || newSrc === oldSrc) return
      triggerComboBurst()
    }
)

// 2. Когда дошли до последнего комбо (x5 / progressX5 >= 100)
watch(
    [() => comboMultiplier.value, () => progressX5.value],
    ([mult, p5]) => {
      const isMaxReached = mult >= 5 || p5 >= 100

      if (isMaxReached && !hasReachedMaxCombo.value) {
        hasReachedMaxCombo.value = true
        triggerComboBurst()
      } else if (!isMaxReached) {
        // Сбрасываем флаг, когда комбо спало ниже максимума, чтобы при новом достижении сработало снова
        hasReachedMaxCombo.value = false
      }
    }
)

watch(location, (newLocation) => {
  if (newLocation === 'home') {
    // if (statusFoam) {
    //   statusFoam.value = false;
    // }
    // locationUrl.value = `/location/home.webp?v=${APP_VERSION}`

  } else if (newLocation === 'bath') {
    // locationUrl.value = `/location/bath.webp?v=${APP_VERSION}`
    gameData.sleep = false
  }
})


function handlePointerDown(event) {
  const trigger = document.querySelector('[data-nameplate-trigger]')
  if (trigger && !gameData.isGameOver) {
    const rect = trigger.getBoundingClientRect()
    if (
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom
    ) {
      event.preventDefault()
      event.stopPropagation()
      trigger.dispatchEvent(new MouseEvent('click', {bubbles: false, cancelable: true}))
      return
    }
  }
  isDragging = true
  handleMultiTouch(event)
  updateEyeLook(event)
}

function handlePointerMove(event) {
  if (isDragging || event.buttons > 0) {
    updateEyeLook(event)
  }
}

function handlePointerEnd() {
  isDragging = false
  resetEyeLook(800)
}

function startRandomLooking() {
  lookInterval = setInterval(() => {
    if (isUserLooking.value || isDragging) return

    const directions = [
      {x: 0, y: 0}, //Смотрит строго прямо (в центр).
      {x: -0.95, y: -0.95},//Смотрит вверх и влево.
      {x: 0.95, y: -0.95},//Смотрит вверх и вправо.
      {x: -0.95, y: 0.95},//Смотрит вниз и влево.
      {x: 0.95, y: 0.95},//Смотрит вниз и вправо.
      {x: 0, y: -0.95}//Смотрит строго вверх.
    ]
    const randomDir = directions[Math.floor(Math.random() * directions.length)]
    pupilOffset.value = randomDir
  }, 4500)

  blinkInterval = setInterval(() => {
    blink.value = true
    setTimeout(() => {
      blink.value = false
    }, 150)
  }, 3500)
}

const handleVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    initGameData()
  }
}

const currentTime = ref('');

function updateClock() {
  const now = new Date();
  currentTime.value = now.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

let clockInterval = null;


const isFetchingWeather = ref(false);
const hasCheckedWeather = ref(false);
const geoDismissed = ref(false);
const showGeoPromptModal = ref(false);

// Показываем оверлей загрузки только когда пользователь уже подтвердил и идёт сам запрос
const showGeoOverlay = computed(() => {
  if (isLoading.value || showGeoPromptModal.value || geoDismissed.value || geoSkipped.value) {
    return false;
  }
  return isFetchingWeather.value;
});

watch(geoPermissionState, (state) => {
  if (state === "denied") {
    showGeoPromptModal.value = false;
    geoDismissed.value = true;
  }
});

function dismissGeoOverlay() {
  skipGeo();
  geoDismissed.value = true;
  isFetchingWeather.value = false;
  fetchWeather();
}

async function requestGeoFromModal() {
  setGeoPromptSkipped(false);
  showGeoPromptModal.value = false;
  resetGeoSkip();
  geoDismissed.value = false;
  isFetchingWeather.value = true;

  try {
    await fetchWeather({force: true, forceGeo: true});
  } finally {
    isFetchingWeather.value = false;
    hasCheckedWeather.value = true;
  }
}

function skipGeoFromModal() {
  setGeoPromptSkipped(true);
  skipGeo();
  geoDismissed.value = true;
  showGeoPromptModal.value = false;
  isFetchingWeather.value = false;
  fetchWeather();
}

const GEO_PROMPT_SKIPPED_KEY = "geo_prompt_skipped";

function isGeoPromptSkipped() {
  return localStorage.getItem(GEO_PROMPT_SKIPPED_KEY) === "1";
}

function setGeoPromptSkipped(value) {
  if (value) {
    localStorage.setItem(GEO_PROMPT_SKIPPED_KEY, "1");
  } else {
    localStorage.removeItem(GEO_PROMPT_SKIPPED_KEY);
  }
}


onMounted(async () => {
  if (window.Telegram?.WebApp) {
    const tg = window.Telegram.WebApp
    if (typeof tg.disableVerticalSwipes === 'function') {
      tg.disableVerticalSwipes()
    }
    try {
      tg.expand()
    } catch (e) {
    }
  }

  updateScale()
  window.addEventListener('resize', updateScale)
  window.addEventListener('orientationchange', () => {
    setTimeout(updateScale, 150)
  })

  const urlParams = new URLSearchParams(window.location.search)
  const urlLang = urlParams.get('lang')
  const resolvedLang =
      urlLang === 'ru' || urlLang === 'en'
          ? urlLang
          : localStorage.getItem('user_language') || 'en'

  i18n.global.locale.value = resolvedLang
  gameData.language = resolvedLang
  localStorage.setItem('user_language', resolvedLang)

  document.addEventListener('visibilitychange', handleVisibilityChange)
  location.value = gameData.sleep && !gameData.isGameOver ? 'bedroom' : 'home'

  startRandomLooking()
  updateClock()
  clockInterval = setInterval(updateClock, 1000)

  if (!isTutorialCompleted.value) {
    if (gameData.level > 2) {
      tutorialStep.value = 0
      localStorage.setItem('tutorial_completed', 'true')
      gameData.tutorialCompleted = true
    } else if (gameData.level === 2) {
      tutorialStep.value = 2
      gameData.cart = []
      gameData.foodLevel = 50
      gameData.energy = 50
      gameData.exp = 0
      addToCart('burger')
      addToCart('soap')
    } else if (gameData.level < 2) {
      tutorialStep.value = 1
    }
  }

  if (localStorage.getItem('pending_level_up') === 'true') {
    localStorage.removeItem('pending_level_up')
    showStatus('levelUp')
  }

  try {
    await syncCoordsFromBackend()

    if (hasSavedCoords() || weatherData.value) {
      isFetchingWeather.value = true
      try {
        await fetchWeather()
      } finally {
        isFetchingWeather.value = false
        hasCheckedWeather.value = true
      }
    } else {
      hasCheckedWeather.value = true
      if (
          !isGeoPromptSkipped() &&
          !geoSkipped.value &&
          !geoDismissed.value &&
          geoPermissionState.value !== 'denied'
      ) {
        showGeoPromptModal.value = true
      }
    }
  } finally {
    // Небольшая пауза на плавный переход, когда погода уже получена
    setTimeout(() => {
      isLoading.value = false
    }, 200)
  }
})

onUnmounted(() => {
  clearInterval(lookInterval)
  clearInterval(blinkInterval)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('resize', updateScale)
  window.removeEventListener('orientationchange', updateScale)
  if (clockInterval) clearInterval(clockInterval);
})
const pumpkinAnimating = ref(false)

const pumpkinAnimation = (event) => {
  if (pumpkinAnimating.value) return

  // Находим игровой холст, чтобы считать координаты относительно него
  const gameCanvas = document.querySelector('.w-\\[320px\\]') || event.currentTarget;
  const rect = gameCanvas.getBoundingClientRect();

  // Получаем координаты с учетом touch или mouse события
  const touch = (event.touches && event.touches.length > 0)
      ? event.touches[0]
      : (event.changedTouches && event.changedTouches.length > 0)
          ? event.changedTouches[0]
          : event;

  const x = touch.clientX - rect.left;
  const y = touch.clientY - rect.top;

  // Передаем точные локальные координаты в addCoin
  addCoin(5, x, y);

  pumpkinAnimating.value = true
  setTimeout(() => {
    pumpkinAnimating.value = false
  }, 200)
}

function handleBallTracking(ballX, ballY, isMoving) {
  // Центр экрана / персонажа внутри блока 300x270 (примерно середина: X=150, Y=135)
  const centerX = 150;
  const centerY = 135;

  // Если мяч неподвижен и не в руке, пусть глаза смотрят по стандартному алгоритму или прямо
  if (!isMoving) {
    pupilOffset.value = {x: 0, y: 0}; // Возвращаем глаза в центр
    return;
  }

  const dx = ballX - centerX;
  const dy = ballY - centerY;

  // Ограничиваем максимальное смещение зрачков (чтобы они не вылезали из глазниц, например, до 4 пикселей)
  const maxPupilOffset = 2;
  const distance = Math.sqrt(dx * dx + dy * dy);

  if (distance === 0) return;

  const nx = (dx / distance) * Math.min(Math.abs(dx) * 0.05, maxPupilOffset);
  const ny = (dy / distance) * Math.min(Math.abs(dy) * 0.05, maxPupilOffset);

  // Передвигаем зрачки
  pupilOffset.value = {x: nx, y: ny};
}

const seasonBgSrc = computed(() => {
  const season = gameData.season || "summer";

  if (season === "winter") {

    if (weatherFlags.value.isSnowCover) {
      return `/location/winter.webp?v=${APP_VERSION}`;
    }
    if (weatherFlags.value.isFrost) {
      return `/location/winter_frost.webp?v=${APP_VERSION}`;
    }
    return `/location/winter_no_snow.webp?v=${APP_VERSION}`;
  }

  return `/location/${season}.webp?v=${APP_VERSION}`;
});


</script>

<template>
  <Transition name="fade">
    <div
        v-if="isLoading"
        class="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br from-[#ABD7DD] via-[#ABD7DD] to-blue-300 text-[#D18900]"
    >
      <div class="relative flex items-center justify-center mb-4">
        <!-- Пульсирующее свечение -->
        <div class="absolute w-24 h-24 rounded-full bg-amber-500/20 animate-ping"></div>

        <!-- Анимированный логотип/иконка -->
        <div
            class="relative w-16 h-16 rounded-full bg-gradient-to-tr from-amber-600 to-yellow-400 p-0.5 shadow-2xl animate-bounce">
          <div
              class="w-full h-full bg-[#FADCCC]  rounded-full flex items-center justify-center border border-amber-300/40">
            <img :src="`/gamePlay/logo_icons.webp?v=${APP_VERSION}`" class="w-10 h-10 object-contain drop-shadow-md"
                 alt="Loading..."/>
          </div>
        </div>
      </div>

      <!-- Текст загрузки -->
      <span class="text-[#D18900] font-extrabold tracking-widest text-sm uppercase drop-shadow-md animate-pulse">
          {{ $t('home_loading') }}
        </span>

      <!-- Спиннер -->
      <div class="mt-4 w-6 h-6 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin"></div>
    </div>
  </Transition>
  <div
      v-if="showGeoPromptModal"
      class="fixed inset-0 z-[9600] flex items-center justify-center bg-black/50 backdrop-blur-xs px-4"
  >
    <div class="w-full max-w-xs rounded-2xl bg-[#FADCCC] border-2 border-amber-400/70 p-5 text-amber-950 shadow-2xl">
      <h3 class="text-base font-extrabold text-amber-900 mb-2">
        {{ $t('geo.geo_modal_title') }}
      </h3>
      <p class="text-xs leading-relaxed text-amber-950/90 mb-4">
        {{ $t('geo.geo_modal_reason') }}
      </p>

      <div class="flex flex-col gap-2">
        <button
            type="button"
            @click="requestGeoFromModal"
            class="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold cursor-pointer transition"
        >
          {{ $t('geo.geo_allow_btn') }}
        </button>
        <button
            type="button"
            @click="skipGeoFromModal"
            class="w-full py-2 px-3 rounded-xl bg-amber-900/10 hover:bg-amber-900/20 text-amber-900 text-xs font-bold cursor-pointer transition"
        >
          {{ $t('skip') }}
        </button>
      </div>
    </div>
  </div>
  <!-- Отдельный экран/оверлей ожидания геоданных после основного лоадера -->
  <div
      v-if="showGeoOverlay"
      class="fixed inset-0 z-[9500] flex flex-col items-center justify-center bg-[#ABD7DD]/90 backdrop-blur-sm text-[#D18900] px-4"
  >
    <div
        class="flex flex-col items-center gap-3 px-6 py-5 rounded-2xl bg-[#FADCCC] border-2 border-amber-400/60 shadow-2xl">
      <div class="w-8 h-8 border-3 border-amber-500/30 border-t-amber-600 rounded-full animate-spin"></div>
      <span class="font-extrabold tracking-wider text-xs uppercase text-center">
      {{ $t('geo.geo_loading') }}
    </span>
      <button
          type="button"
          @click="dismissGeoOverlay"
          class="mt-1 text-[11px] px-3 py-1 rounded-lg bg-amber-600/15 hover:bg-amber-600/25 text-amber-900 font-bold cursor-pointer"
      >
        {{ $t('geo.skip') }}
      </button>
    </div>
  </div>
  <div
      :class="[
    'bg-[#DBEAFE] min-h-dvh transition-colors relative flex flex-col',
    isLoading ? 'duration-0' : 'duration-3000',
    weatherFlags.isNight
      ? 'bg-linear-to-r from-blue-900 via-blue-800 to-blue-950'
      : 'bg-linear-65 from-yellow-300 via-yellow-600 to-orange-600',
  ]"
      style="padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);"
  >

    <PetHeaderMenu class="mb-1 shrink-0"/>

    <!-- Масштабируемый игровой блок (холст + меню) -->
    <div class="flex-1 flex flex-col items-center justify-start overflow-x-hidden px-1">
      <!-- Внешний контейнер занимает реальное место после scale -->
      <div
          class="overflow-hidden"
          :style="{
            width: (BASE_WIDTH * scale) + 'px',
            height: (540 * scale) + 'px'   // ~270 холст + ~270 меню
          }"
      >
        <div
            class="origin-top-left"
            :style="{
              transform: `scale(${scale})`,
              width: BASE_WIDTH + 'px',

            }"
        >
          <!-- Холст -->
          <div class="relative flex justify-center w-full">

            <div :class="[
  'relative w-[300px] h-[270px] border-2  overflow-hidden rounded-2xl object-cover duration-1000',
   weatherFlags.isNight ? 'bg-[#0F175C] border-blue-600' :weatherFlags.isCloudy ?'bg-gray-400  border-gray-400 ':'bg-[#98E5FE] border-orange-600 ',
]">


              <SunAndMoon :instant="isLoading"/>
              <Clouds/>


              <!-- Фон локации -->
              <div class="absolute inset-0 pointer-events-none ">
                <div v-show="location==='home' || location === 'food'">
                  <img
                      :src="`/location/home.webp?v=${APP_VERSION}`"
                      fetchpriority="high"
                      decoding="sync"
                      class="w-[320px] h-[270px] relative z-5 sleep-fade-filter"
                      :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                  />
                  <WetherData/>
                  <img
                      :src="seasonBgSrc"
                      id="season-bg"
                      alt="Season background"
                      class="absolute top-0 z-0 w-[320px] h-[270px] sleep-fade-filter"
                      :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                  />
                </div>

                <img
                    v-show="location==='bath'"
                    :src="`/location/bath.webp?v=${APP_VERSION}`"
                    fetchpriority="high"
                    decoding="sync"
                    class="w-[320px] h-[270px] sleep-fade-filter"
                    :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                />

                <div v-show="location === 'bedroom'">
                  <img
                      :src="`/location/bedroom.webp?v=${APP_VERSION}`"
                      fetchpriority="high"
                      decoding="sync"
                      class="w-[320px] h-[270px] relative z-5 sleep-fade-filter"
                      :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                  />
                  <WetherData/>
                  <img
                      :src="seasonBgSrc"
                      id="season-bg"
                      alt="Season background"
                      class="absolute top-0 z-0 w-[320px] h-[270px] sleep-fade-filter"
                      :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                  />
                </div>

                <Nameplate
                    class="pointer-events-auto "
                    :class="location === 'bedroom'?'sleep-fade-filter':''"
                    :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                />
                <WindyLeaves
                    :location="location"
                    class="sleep-fade-filter"
                    :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                />
                <Rain
                    v-show="location==='home' || location === 'food' || location==='bedroom'"
                    class="sleep-fade-filter"
                    :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                />
              </div>


              <div
                  v-if="location==='home'|| location === 'food'"
                  class="absolute right-11.5 top-19 z-10 text-[9.5px] leading-none text-red-600 font-bold pointer-events-none scale-60 origin-right transition-all duration-500"
                  :class="{ 'drop-shadow-[0_0_6px_rgba(239,68,68,0.9)] text-red-500 brightness-125': gameData.sleep }"
              >
                {{ currentTime }}
              </div>
              <div
                  v-if="location==='bedroom'"
                  class="absolute left-17 top-31 z-10 text-[9.5px] leading-none text-red-600 font-bold pointer-events-none scale-60 origin-right transition-all duration-500"
                  :class="{ 'drop-shadow-[0_0_6px_rgba(239,68,68,0.9)] text-red-500 brightness-125': gameData.sleep }"
              >
                {{ currentTime }}
              </div>
              <Thermostat/>
              <div v-if="isPressButtonVisible && (location==='home'|| location === 'food')"   class="absolute  z-70 w-2 right-20 top-23 " ref="pressButtonRef"  @click.stop="togglePressButton">
                <img

                    :src="isTapGameOpen?`/gamePlay/lever_on.webp`:`/gamePlay/lever_off.webp`"
                    class="w-full h-full"
                    alt="lever"
                />

              </div>



              <TapDropMiniGame
                  v-model="isTapGameOpen"
                  :avoid-el="pressButtonRef"
                  :target-lifetime-ms="1600"
                  :spawn-delay-ms="650"
                  @target-focus="handleTargetFocus"
              />
              <div v-if="gameData.sleep && location === 'bedroom'" class="absolute top-6 left-19">
                <div class="relative flex items-center justify-center p-12">
                  <!-- Ореол света ночника -->
                  <div class="absolute top-12 right-10 z-20 flex items-center justify-center">
                    <div class="absolute top-12 -right-18 w-52 h-56 blur-lg -rotate-30 opacity-85 pointer-events-none">
                      <div
                          class="w-full h-full bg-[conic-gradient(from_150deg_at_90%_0%,rgba(253,224,71,0.6)_0deg,rgba(251,191,36,0.1)_180deg,transparent_180deg)]"></div>
                    </div>
                    <div class="absolute w-23 h-20 -top-5 blur-xl -right-10 bg-amber-300/30 pointer-events-none"></div>
                    <div
                        class="relative z-10 w-5 h-5 top-5 left-3.5 bg-yellow-100 rounded-full rotate-12 blur-[3px] opacity-25 shadow-[0_0_20px_#fde047]"></div>
                    <div
                        class="relative z-10 w-3 h-1 top-5 -left-1 bg-yellow-300 brightness-130 rounded-full blur-[3px] shadow-[0_0_20px_#fde047]"></div>
                  </div>
                </div>
              </div>

              <!-- 🎃 ТЫКВА с замедленным и плавным ночным переходом (3 секунды) -->


              <!-- Монетки / Опыт -->
              <CoinsAndXP v-if="gameData.level>1"/>
              <Status
                  :class="[1,3,4,7, 8].includes(tutorialStep)? 'z-210' : ''"
                  v-if="activeStatus.show"
                  :status="true"
                  :text="activeStatus.text"
                  :image="activeStatus.image"
                  :additional="activeStatus.additional"
                  :energyAdditional="activeStatus.energyAdditional"
                  :energy-image="activeStatus.energyImage"
                  :text-color="activeStatus.textColor"
                  :bg-color="activeStatus.bgColor"
                  :weight="activeStatus.weight"
                  :height="activeStatus.height"
                  class="pointer-events-auto"
              />

              <!-- Зона персонажа (исправлены классы transition и синтаксис :class) -->
              <div
                  id="tutorial-pet"
                  @pointerdown="handlePointerDown($event)"
                  @pointermove="handlePointerMove($event)"
                  @pointerup="handlePointerEnd"
                  @pointercancel="handlePointerEnd"
                  @pointerleave="handlePointerEnd"
                  class="absolute inset-0 z-10 flex justify-center items-center cursor-pointer touch-none select-none"
                  :class="location === 'bedroom'?'sleep-fade-filter':''"
                  :style="{ filter: gameData.sleep ? 'brightness(0.3)' : 'brightness(1)' }"
                  style="will-change: filter; -webkit-backface-visibility: hidden;"
              >


                <!-- Табличка с именем -->

                <CharacterBedRoom v-if="location === 'bedroom'"/>
                <Character v-else/>

                <!-- Оверлеи и элементы поверх персонажа -->
                <div class="absolute inset-0 w-full h-full pointer-events-none">
                  <Transition name="combo-fade">
                    <div
                        v-if="isComboAnimating && isTutorialCompleted"
                        class="absolute right-30 top-30 select-none z-50 animate-float-combo pointer-events-none"
                        :class="activeComboMeta.sizeClass"
                    >
                      <div
                          class="w-full h-full relative"
                          :class="{ 'combo-level-burst': isComboUpgrading }"
                      >
                        <!-- Тёмная подложка -->
                        <img
                            :src="activeComboMeta.src"
                            class="absolute inset-0 w-full h-full brightness-45 object-contain"
                            alt="combo-bg"
                        />
                        <!-- Заполняемый слой по прогрессу -->
                        <img
                            :src="activeComboMeta.src"
                            class="absolute inset-0 w-full h-full transition-all brightness-110 duration-75 ease-linear object-contain"

                            :style="{ clipPath: `inset(${getClipInset(activeComboMeta.progress)})` }"
                            alt="combo-fill"
                        />
                      </div>
                    </div>
                  </Transition>


                  <PetFoam :status-foam="statusFoam" :status-shower="statusShower" :bg-color="colorFoam"/>

                  <PetShower :status-shower="statusShower" :x="showerX" :y="showerY"/>

                  <Poop
                      v-show="gameData.isPooped && (location==='home' || location==='food')"
                      class="pointer-events-auto"
                  />


                </div>

              </div>
              <BouncingBall v-if="location==='home' || location==='food'" :on-ball-move="handleBallTracking"/>
            </div>

          </div> <!-- end relative flex justify-center (холст) -->

          <!-- Меню (внутри масштабируемого блока) -->

          <PetMenu/>

        </div> <!-- end transform scale -->
      </div> <!-- end size-constrained wrapper -->
    </div> <!-- end flex-1 container -->

  </div>
  <TutorialOverlay/>
  <FortuneWheel v-if="!showGeoPromptModal && !showGeoOverlay"/>
  <PetSideMenu/>
  <PetActivity/>
  <moodModal v-if="!showGeoPromptModal && !showGeoOverlay"/>
  <ShopModal :is-open="isShopOpen" @close="isShopOpen = false"/>
  <WeatherForecastModal v-model="isForecastOpen" @close="isForecastOpen = false"/>
</template>

<style scoped>


.body-fade {
  /* Менять время плавно здесь: например 1000ms, 3000ms, 5000ms */
  transition: opacity 50ms ease-in-out !important;
  will-change: opacity;
}

.fade-sun-enter-active,
.fade-sun-leave-active {
  transition: opacity 1s ease;
}

.fade-sun-enter-from,
.fade-sun-leave-to {
  opacity: 0;
  transform: scale(1);
}

@keyframes moonFlash {
  0% {
    opacity: 0;
  }
  15% {
    opacity: 0.45;
  }
  45% {
    opacity: 0.45;
  }
  100% {
    opacity: 0;
  }
}

.animate-moonFlash {
  animation: moonFlash 1.5s cubic-bezier(0.25, 1, 0.5, 1) forwards;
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

.sleep-fade-filter {
  transition: filter 1000ms ease-in-out;
  will-change: filter;
}
</style>