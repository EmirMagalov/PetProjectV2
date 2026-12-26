<script setup>
import i18n from "@/scripts/locales/i18n.js";
import {computed, ref, watch} from "vue";
import {gameData, showStatsModal} from "@/scripts/useGameStore.js";
import {
  STREAK_REWARDS,
  canClaimStreak,
  claimStreakReward,
  currentStreak,
  currentStreakReward,
  isClaimingStreak,
} from "@/scripts/streak.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";
import {refreshWeatherLang, weatherData} from "@/scripts/weather.js";

const activeTab = ref('stats');
const claimFeedback = ref('');

watch(showStatsModal, (isOpen) => {
  if (isOpen && canClaimStreak.value) {
    activeTab.value = 'streak';
  }
  if (!isOpen) {
    claimFeedback.value = '';
  }
});

const activeDayIndex = computed(() => {
  const s = currentStreak.value || 1;
  return ((Math.max(1, s) - 1) % STREAK_REWARDS.length);
});

const isDayClaimed = (index) => {
  if (!currentStreak.value) return false;
  if (index < activeDayIndex.value) return true;
  if (index === activeDayIndex.value) return !canClaimStreak.value;
  return false;
};

async function handleClaimStreak() {
  claimFeedback.value = '';
  const res = await claimStreakReward();
  if (res?.success) {
    claimFeedback.value = i18n.global.locale.value === 'ru'
        ? `+${res.reward} монет и +${res.exp} опыта!`
        : `+${res.reward} coins and +${res.exp} exp!`;
  }
}

// 🌐 Функция переключения языка
const changeLanguage = async (lang) => {
  i18n.global.locale.value = lang;
  localStorage.setItem('user_language', lang);
  if (gameData) {
    gameData.language = lang;
    await refreshWeatherLang(lang);
  }
  try {
    // await syncToBackend()
  } catch (error) {
    console.error(error);
  }
};

function formatFullNumber(num) {
  if (num === undefined || num === null) return '0';
  return num.toLocaleString('ru-RU');
}

const BOT_USERNAME = import.meta.env.VITE_BOT_USERNAME || 'mylittlepocketpet_bot'

function openBotForGeo() {
  const url = `https://t.me/${BOT_USERNAME}?start=geo`;
  const tg = window.Telegram?.WebApp;

  if (tg && typeof tg.openTelegramLink === "function") {
    tg.openTelegramLink(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
</script>

<template>
  <!-- Модальное окно со скроллом и вкладками -->
  <Teleport to="body">
    <Transition name="fade">
      <div
          v-if="showStatsModal"
          class="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          @click.self="showStatsModal = false"
      >
        <div
            class="bg-[#fff6ef] border-2 border-[#3399FF] rounded-3xl p-5 w-full max-w-xs min-h-50 max-h-140 shadow-2xl relative flex flex-col justify-between">

          <!-- Шапка: Переключатель вкладок + Кнопки смены языка -->
          <div class="flex flex-col gap-2 shrink-0">
            <div class="flex justify-end items-center px-1">
              <div class="flex gap-1">
                <button
                    @click="changeLanguage('en')"
                    class="px-2 py-0.5 text-[11px] font-bold rounded-lg border transition-all"
                    :class="$i18n.locale === 'en' ? 'bg-[#3399FF] text-white border-[#3399FF]' : 'bg-white/60 text-gray-600 border-gray-300'"
                >
                  EN
                </button>
                <button
                    @click="changeLanguage('ru')"
                    class="px-2 py-0.5 text-[11px] font-bold rounded-lg border transition-all"
                    :class="$i18n.locale === 'ru' ? 'bg-[#3399FF] text-white border-[#3399FF]' : 'bg-white/60 text-gray-600 border-gray-300'"
                >
                  RU
                </button>
              </div>
            </div>

            <!-- Сообщение, если геоданные / погода по гео недоступны -->
            <div
                v-if="!weatherData"
                @click="openBotForGeo"
                role="button"
                tabindex="0"
                @keydown.enter="openBotForGeo"
                class="px-3 py-1.5 rounded-2xl bg-amber-100/90 border border-amber-300 text-[11px] leading-snug text-amber-900 font-medium cursor-pointer active:scale-[0.99] transition"
            >
              {{ $t('geo.no_geo') }}
            </div>
            <div
                v-else
                @click="openBotForGeo"
                role="button"
                tabindex="0"
                @keydown.enter="openBotForGeo"
                class="px-3 py-1.5 rounded-2xl bg-amber-100/90 border border-amber-300 text-[11px] leading-snug text-amber-900 font-medium cursor-pointer active:scale-[0.99] transition"
            >
              <div class="flex items-center gap-1">
                <img class="w-5" src="/gamePlay/location.webp" alt="">
                <span>{{ $t('geo.geo_update_hint') }}</span>
              </div>
            </div>

            <!-- Переключатель вкладок -->
            <div v-show="gameData.level > 1" class="flex bg-[#98E5FE]/60 p-1 rounded-2xl border border-[#3399FF]">
              <button
                  @click="activeTab = 'stats'"
                  class="flex-1 py-1.5 text-xs font-bold rounded-xl transition-all"
                  :class="activeTab === 'stats' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-600 hover:text-gray-800'"
              >
                <span class="flex items-center justify-center gap-1">
                  <img src="/gamePlay/statistics.webp" class="w-5" alt="">
                  {{ $t(`intelligence`) }}
                </span>
              </button>
              <button
                  @click="activeTab = 'streak'"
                  class="relative flex-1 py-1.5 text-xs font-bold rounded-xl transition-all"
                  :class="activeTab === 'streak' ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-600 hover:text-gray-800'"
              >
                <span class="flex items-center justify-center gap-1">
                  <img src="/gamePlay/calendar.webp" class="w-5" alt="">
                  {{ $i18n.locale === 'ru' ? 'Стрик' : 'Streak' }}
                </span>

                <img
                    v-if="canClaimStreak"
                    src="/gamePlay/exclamation_mark.webp"
                    alt=""
                    class="w-6 -top-1.5 -right-1 absolute animate-pulse pointer-events-none"
                >
              </button>
            </div>
          </div>

          <!-- Центральный блок с контентом и скроллом -->
          <div v-show="gameData.level > 1" class="flex-1 overflow-y-auto my-2 pr-1 custom-scroll">
            <!-- Вкладка "Стрик" -->
            <div v-if="activeTab === 'streak'" class="flex flex-col gap-2.5 mt-1">
              <!-- Карточка текущего стрика -->
              <div class="flex items-center justify-center bg-gradient-to-r from-amber-100/90 to-sky-100/90 p-3 rounded-2xl border border-[#3399FF]/50">
                <div class="text-center">
                  <div class="text-lg font-semibold text-gray-600">
                    {{ $i18n.locale === 'ru' ? 'Ежедневная серия' : 'Daily Streak' }}
                  </div>
                  <div class="relative inline-flex items-center justify-center w-20 h-20 text-lg font-extrabold text-white text-shadow-md text-shadow-black">
                    <img src="/gamePlay/calendar.webp" class="w-full h-full object-contain" alt="">
                    <span class="absolute inset-0 flex items-center justify-center pt-3 drop-shadow-[0_1px_1px_rgba(255,255,255,0.9)]">
    {{ currentStreak }}
  </span>
                  </div>

                </div>
<!--                <div class="text-right">-->
<!--                  <div class="text-[11px] font-semibold text-gray-600">-->
<!--                    {{ $i18n.locale === 'ru' ? 'Награда дня' : 'Today reward' }}-->
<!--                  </div>-->
<!--                  <div class="flex items-center justify-end gap-1 text-sm font-bold text-amber-700">-->
<!--                    <img :src="`/gamePlay/coin.webp?v=${APP_VERSION}`" alt="" width="16">-->
<!--                    <span>+{{ currentStreakReward.coins }}</span>-->
<!--                    <span class="text-xs text-sky-700">+{{ currentStreakReward.exp }} XP</span>-->
<!--                  </div>-->
<!--                </div>-->
              </div>

              <!-- Сетка 7 дней: все ячейки одинакового размера -->
              <div class="grid grid-cols-3 gap-1.5 auto-rows-fr">
                <div
                    v-for="(item, idx) in STREAK_REWARDS"
                    :key="item.day"
                    class="relative overflow-hidden flex flex-col items-center justify-center h-18 px-1.5 py-2 rounded-2xl border text-center transition-all"
                    :class="[
                      idx === STREAK_REWARDS.length - 1 ? 'col-start-2' : '',
                      idx === activeDayIndex && canClaimStreak
                        ? 'bg-amber-100 border-amber-500 ring-2 ring-amber-300'
                        : isDayClaimed(idx)
                          ? 'bg-emerald-50/90 border-emerald-300 opacity-85'
                          : 'bg-white/70 border-[#f7c9a5]/60'
                    ]"
                >
                  <span class="text-[10px] font-bold text-gray-500 leading-tight">
                    {{ $i18n.locale === 'ru' ? `День ${item.day}` : `Day ${item.day}` }}
                  </span>
                  <div class="flex items-center justify-center gap-0.5 my-0.5">
                    <img :src="`/gamePlay/coin.webp?v=${APP_VERSION}`" alt="" width="13">
                    <span class="text-xs font-extrabold text-gray-800">{{ item.coins }}</span>
                  </div>
                  <span class="text-[10px] font-semibold leading-tight text-sky-600">
                    {{ `+${item.exp} XP` }}
                  </span>

                  <div
                      v-if="isDayClaimed(idx)"
                      class="absolute inset-0 bg-emerald-500/20 flex items-center justify-center pointer-events-none"
                  >
                    <img
                        :src="`/gamePlay/check.webp?v=${APP_VERSION}`"
                        alt=""
                        class="w-full h-full object-contain p-1.5 opacity-90"
                    >
                  </div>
                </div>
              </div>

              <!-- Кнопка получения награды -->
              <button
                  @click="handleClaimStreak"
                  :disabled="!canClaimStreak || isClaimingStreak"
                  class="w-full py-2.5 rounded-2xl font-bold text-sm border transition-all active:scale-95"
                  :class="canClaimStreak
                    ? 'bg-amber-400 hover:bg-amber-500 text-gray-900 border-amber-600 shadow-md'
                    : 'bg-gray-200/80 text-gray-500 border-gray-300 cursor-not-allowed'"
              >
                <span v-if="isClaimingStreak">
                  {{ $i18n.locale === 'ru' ? 'Получаем...' : 'Claiming...' }}
                </span>
                <span v-else-if="canClaimStreak">
                  {{ $i18n.locale === 'ru' ? 'Забрать награду' : 'Claim reward' }}
                </span>
                <span v-else>
                  {{ $i18n.locale === 'ru' ? 'Награда за сегодня получена' : 'Claimed for today' }}
                </span>
              </button>

              <div v-if="claimFeedback" class="text-center text-xs font-bold text-emerald-700">
                {{ claimFeedback }}
              </div>
            </div>

            <!-- Вкладка "Сведения" -->
            <div v-else-if="activeTab === 'stats'" class="flex flex-col gap-2 text-sm mt-2">
              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <span class="font-semibold text-gray-600">{{ $t(`level`) }}:</span>
                <span class="font-bold text-gray-800">{{ gameData.level }} ({{
                    $t(`exp`)
                  }}: {{ Math.floor(gameData.exp) }}/{{ Number(gameData.level) * 100 }})</span>
              </div>

              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/coin.webp?v=${APP_VERSION}`" alt="Монеты" width="18">
                  <span class="font-semibold text-gray-600">{{ $t(`coins`) }}</span>
                </div>
                <span class="font-bold text-amber-600">{{ formatFullNumber(gameData.coins) }}</span>
              </div>

              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/click_icon.webp?v=${APP_VERSION}`" alt="Клики" width="20">
                  <span class="font-semibold text-gray-600">{{ $t(`total_clicks`) }}</span>
                </div>
                <span class="font-bold text-gray-800">{{ formatFullNumber(gameData.clickCounter) }}</span>
              </div>

              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/left_icon.webp?v=${APP_VERSION}`" alt="Смерти" width="20">
                  <span class="font-semibold text-gray-600">{{ $t(`total_deaths`) }}:</span>
                </div>
                <span class="font-bold text-gray-800">{{ formatFullNumber(gameData.deathsCount) }}</span>
              </div>

              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/hunger.webp?v=${APP_VERSION}`" alt="Сытость" width="18">
                  <span class="font-semibold text-gray-600">{{ $t(`satiety`) }}</span>
                </div>
                <span class="font-bold text-gray-800">{{ Math.trunc(gameData.foodLevel) }}%</span>
              </div>

              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/energy.webp?v=${APP_VERSION}`" alt="Энергия" width="18">
                  <span class="font-semibold text-gray-600">{{ $t(`energy`) }}</span>
                </div>
                <span class="font-bold text-gray-800">{{ Math.trunc(gameData.energy) }}%</span>
              </div>
              <div class="flex justify-between items-center bg-white/60 p-2.5 rounded-2xl border border-[#f7c9a5]/40">
                <div class="flex items-center gap-1.5">
                  <img :src="`/gamePlay/play_icon.webp?v=${APP_VERSION}`" alt="Развлечения" width="18">
                  <span class="font-semibold text-gray-600">{{ $t(`entertainment`) }}</span>
                </div>
                <span class="font-bold text-gray-800">{{ Math.trunc(gameData.funLevel) }}%</span>
              </div>
            </div>
          </div>

          <!-- Нижняя кнопка «Закрыть» -->
          <button
              @click="showStatsModal = false"
              class="w-full bg-[#98E5FE] hover:bg-[#f3b584] text-gray-800 font-bold py-2 rounded-2xl border border-[#3399FF] transition-colors active:scale-95 shrink-0"
          >
            {{ $t(`close`) }}
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.custom-scroll::-webkit-scrollbar {
  width: 4px;
}

.custom-scroll::-webkit-scrollbar-track {
  background: rgba(0, 0, 0, 0.03);
  border-radius: 4px;
}

.custom-scroll::-webkit-scrollbar-thumb {
  background: rgba(247, 201, 165, 0.8);
  border-radius: 4px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
