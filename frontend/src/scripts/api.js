import axios from 'axios'
import {gameData, isGameInitialized, tutorialStep} from './useGameStore.js'
import {ref} from "vue";
import {syncFortuneTime} from "@/scripts/fortune.js";
import i18n from "@/scripts/locales/i18n.js";
import {syncMoodTime} from "@/scripts/mood.js";
// import {syncStreakCountdown} from "@/scripts/streak.js";

export const API_URL = import.meta.env.VITE_API_URL || '/api'
export let tgId = import.meta.env.VITE_USER_ID || null
export const isApiError = ref(false) // 👈 Флаг ошибки бэкенда
export const errorMessage = ref('')  // 👈 Текст ошибки
export const isLoading = ref(true)

let isInitializing = false
let isMaster = true
let isDuplicate = false
let isDataLoaded = false
let isSyncLocked = false // Блокировщик сохранения при фокусе/возвращении

const TAB_ID = Math.random().toString(36).substring(2)
const currentSessionKey = window.Telegram?.WebApp?.initData || 'web_debug_mode'
const savedSessionKey = sessionStorage.getItem('tg_session_signature')
const channel = new BroadcastChannel('game_master_channel')
let deviceId = localStorage.getItem('game_device_id')


if (!deviceId) {
    deviceId = Math.random().toString(36).substring(2) + Date.now().toString(36)
    localStorage.setItem('game_device_id', deviceId)
}
// Слушаем другие вкладки
channel.onmessage = (event) => {
    if (event.data.type === 'WHO_IS_MASTER') {
        if (isMaster && !isDuplicate) {
            channel.postMessage({type: 'I_AM_MASTER', id: TAB_ID})
        }
    } else if (event.data.type === 'I_AM_MASTER') {
        if (event.data.id !== TAB_ID) {
            isDuplicate = true
            isMaster = false

            // 🛑 БЛОКИРУЕМ НОВУЮ ВКЛАДКУ ПРИНУДИТЕЛЬНО
            document.body.innerHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #1a1a1a; color: #fff; font-family: sans-serif; text-align: center; padding: 20px;">
                    <h2 style="color: #ff4757;">${i18n.global.t('store.already_open_device')}</h2>
                </div>
            `
        }
    }
}

// При старте спрашиваем, есть ли уже открытая игра
channel.postMessage({type: 'WHO_IS_MASTER'})

// Функция проверки "мы мастер"
function isMasterTab() {
    return isMaster && !isDuplicate
}

// Функция проверки "мы активная вкладка"
function isCurrentTabActive() {
    return isMasterTab() && document.visibilityState === 'visible'
}

// Периодически пингуем
setInterval(() => {
    if (isMaster && !isDuplicate) {
        channel.postMessage({type: 'I_AM_MASTER', id: TAB_ID})
    }
}, 2000)

// --- 2. ФЛАГИ СОСТОЯНИЯ ---


if (savedSessionKey && savedSessionKey !== currentSessionKey) {
    // console.warn("🔄 Обнаружен новый вход через бота! Принудительно перезагружаем страницу...")
    sessionStorage.setItem('tg_session_signature', currentSessionKey)
    window.location.reload()
} else {
    sessionStorage.setItem('tg_session_signature', currentSessionKey)
}

// --- 4. ЗАГРУЗКА И СИНХРОНИЗАЦИЯ ДАННЫХ ---
export async function initGameData() {
    if (isInitializing) {
        // console.warn("⏳ initGameData уже выполняется, пропускаем повторный вызов.")
        return
    }

    isInitializing = true

    try {
        if (!tgId) {
            tgId = import.meta.env.VITE_USER_ID || window.Telegram?.WebApp?.initDataUnsafe?.user?.id
        }

        if (!tgId) {
            // console.warn("⚠️ Не удалось определить tgId пользователя. Ждем Telegram WebApp...")
            await new Promise(resolve => setTimeout(resolve, 300))
            tgId = import.meta.env.VITE_USER_ID || window.Telegram?.WebApp?.initDataUnsafe?.user?.id
        }

        if (!tgId) {
            // console.error("❌ tgId так и не был найден!")
            isApiError.value = true
            errorMessage.value = i18n.global.t('store.user_not_found')
            isLoading.value = false
            return
        }

        isDataLoaded = false
        isApiError.value = false
        isLoading.value = true

        const maxRetries = 5;

        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            if (!isMasterTab()) {
                // console.warn("⚠️ Загрузка отменена: вкладка не является ведущей.")
                return
            }

            try {
                const minDelay = new Promise(resolve => setTimeout(resolve, 800))
                const [response] = await Promise.all([
                    axios.get(`${API_URL}/${tgId}`, {
                        params: {
                            device_id: deviceId,
                            _t: Date.now()
                        }
                    }),
                    minDelay
                ])

                const serverData = response.data
                if (serverData.last_fortune_spin !== undefined) {
                    syncFortuneTime(serverData.last_fortune_spin, serverData.paid_spin_count);
                }

                gameData.name = serverData.name && serverData.name.trim() ? serverData.name : ''
                gameData.level = serverData.level
                gameData.exp = serverData.exp
                gameData.coins = serverData.coins
                gameData.lives = serverData.lives
                gameData.deathsCount = serverData.deaths_count
                gameData.fatCount = serverData.fat_count
                gameData.foodLevel = serverData.food_level
                gameData.funLevel = serverData.fun_level
                gameData.energy = serverData.energy
                gameData.stinky = serverData.stinky
                gameData.clickCounter = serverData.click_counter
                gameData.sleep = serverData.sleep
                gameData.sleepEndTime = serverData.sleep_end_time
                gameData.fastfoodStreak = serverData.fastfood_streak
                gameData.isFat = serverData.is_fat
                gameData.sick = serverData.sick
                gameData.isPooped = serverData.is_pooped
                gameData.addictionStreak = serverData.addiction_streak
                gameData.cart = serverData.cart || {}
                gameData.daily_tasks = serverData.daily_tasks || {
                    feed: {progress: 0, claimed: false},
                    wash: {progress: 0, claimed: false},
                    click: {progress: 0, claimed: false}
                }
                gameData.unlockedHeads = serverData.unlocked_heads || []
                gameData.equippedHead = serverData.equipped_head || null
                gameData.unlockedClothes = serverData.unlocked_clothes || []
                gameData.equippedClothes = serverData.equipped_clothes || null
                gameData.lastUpdate = serverData.last_update ? Math.floor(serverData.last_update * 1000) : Date.now()
                gameData.tutorialCompleted = serverData.tutorial_completed || false
                gameData.referredBy = serverData.referred_by || false
                gameData.isGameOver = serverData.is_game_over || false
                gameData.match3Level = serverData.match3_level || 1
                gameData.login_streak = serverData.login_streak ?? 0
                gameData.last_streak_date = serverData.last_streak_date || ''
                gameData.streak_claimed_date = serverData.streak_claimed_date || ''
                gameData.canClaimStreak = Boolean(serverData.can_claim_streak)
                gameData.streakResetSeconds = Math.max(0, Number(serverData.streak_reset_in_seconds) || 0)
                gameData.user_mood = serverData.mood_state || null

                if (serverData.language) {
                    gameData.language = serverData.language
                }
                if (gameData.level >= 60 && gameData.lives > 2) {
                    gameData.lives = 2;
                }

                const localTutorialDone = localStorage.getItem('tutorial_completed') === 'true'
                if (localTutorialDone) {
                    gameData.tutorialCompleted = true
                    tutorialStep.value = 0
                }

                if (gameData.tutorialCompleted) {
                    localStorage.setItem('tutorial_completed', 'true')
                    tutorialStep.value = 0

                    if (!serverData.tutorial_completed) {
                        // console.log("🔄 Обнаружен локальный прогресс туториала. Синхронизируем с сервером...")
                        try {
                            await syncToBackend()
                        } catch (error) {
                            console.error(error);
                        }
                    }
                }

                isDataLoaded = true
                const moodUpdatedAt = serverData.mood_updated_at ?? serverData.mood_state?.updated_at ?? 0;
                syncMoodTime(moodUpdatedAt);
                isGameInitialized.value = true
                setTimeout(() => {
                    isLoading.value = false;
                }, 500);

                return;
            } catch (e) {
                if (e.response && e.response.status === 403) {
                    isLoading.value = false
                    isApiError.value = true

                    document.body.innerHTML = `
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #1a1a1a; color: #fff; font-family: sans-serif; text-align: center; padding: 20px;">
                            <h2 style="color: #ff4757;">${i18n.global.t('store.device_already_open')}</h2>
                            <p style="color: #aaa; margin-top: 10px;">${i18n.global.t('store.close_other_device')}</p>
                        </div>
                    `
                    return;
                }

                // console.warn(`⚠️ Попытка ${attempt} из ${maxRetries} не удалась...`, e)

                if (attempt === maxRetries) {
                    // console.error("❌ Не удалось подключиться к бэкенду после всех попыток.")
                    isApiError.value = true
                    errorMessage.value = i18n.global.t('store.server_unavailable')
                } else {
                    await new Promise(resolve => setTimeout(resolve, 2000))
                }
            }
        }
    } finally {
        isInitializing = false
    }
}

export async function resetPet() {
    // const tgId = import.meta.env.VITE_USER_ID || window.Telegram?.WebApp?.initDataUnsafe?.user?.id

    try {
        await axios.post(`${API_URL}/reset`, {tg_id: tgId})
        return true
    } catch (e) {
        // console.error("❌ Ошибка при сбросе питомца:", e)
        return false
    }
}


function getPayload() {
    // const tgId = import.meta.env.VITE_USER_ID || window.Telegram?.WebApp?.initDataUnsafe?.user?.id

    return {
        tg_id: tgId,
        device_id: deviceId,
        name: gameData.name,
        level: gameData.level,
        exp: gameData.exp,
        coins: gameData.coins,
        cart: gameData.cart,
        lives: gameData.lives,
        deaths_count: gameData.deathsCount,
        fat_count: gameData.fatCount,
        food_level: gameData.foodLevel,
        fun_level: gameData.funLevel,
        energy: gameData.energy,
        stinky: gameData.stinky,
        sleep: gameData.sleep,
        click_counter: gameData.clickCounter,
        sleep_end_time: gameData.sleepEndTime,
        fastfood_streak: gameData.fastfoodStreak,
        is_fat: gameData.isFat,
        sick: gameData.sick,
        is_pooped: gameData.isPooped,
        unlocked_heads: gameData.unlockedHeads,
        equipped_head: gameData.equippedHead,
        equipped_clothes: gameData.equippedClothes,
        unlocked_clothes: gameData.unlockedClothes,
        addiction_streak: gameData.addictionStreak,
        tutorial_completed: gameData.tutorialCompleted,
        daily_tasks: gameData.daily_tasks,
        language: gameData.language,
        is_game_over:gameData.isGameOver,
        match3_level:gameData.match3Level,
        login_streak: gameData.login_streak,
        last_streak_date: gameData.last_streak_date,
        streak_claimed_date: gameData.streak_claimed_date,
        last_update: Math.floor(Date.now() / 1000)
    }
}


export async function syncToBackend() {
    // console.log('📤 syncToBackend call', { isSyncLocked, isDataLoaded, active: isCurrentTabActive() })
    // console.trace('TRACE syncToBackend')
    if (!isCurrentTabActive() || !isDataLoaded || isSyncLocked) {
        return
    }

    // console.warn('📤 POST /api/update', new Error().stack)
    try {
        await axios.post(`${API_URL}/update`, getPayload())
    } catch (e) {
        // console.error("❌ Ошибка сохранения:", e)
    }
}

// Запускаем автосохранение каждые 15 секунд
setInterval(syncToBackend, 15000)

// --- 5. ОБРАБОТЧИК ЖИЗНЕННОГО ЦИКЛА ---
function sendBeaconUpdate() {
    if (!isMasterTab() || !isDataLoaded) return


    const payload = JSON.stringify(getPayload())

    const blob = new Blob([payload], {type: 'application/json'})
    navigator.sendBeacon(`${API_URL}/update`, blob)
}

document.addEventListener('visibilitychange', () => {
    if (!isMasterTab()) return

    if (document.visibilityState === 'hidden' && isDataLoaded) {
        sendBeaconUpdate()
    }

    if (document.visibilityState === 'visible') {
        isSyncLocked = true
        initGameData()
            // .catch(err => console.error("❌ Ошибка при возврате в игру:", err))
            .finally(() => {
                setTimeout(() => {
                    isSyncLocked = false
                }, 500)
            })
    }
})

// Дополнительная страховка при перезагрузке / закрытии вкладки
window.addEventListener('pagehide', () => {
    sendBeaconUpdate()
})

// Говорим Telegram WebApp, что приложение готово
if (window.Telegram?.WebApp) {
    window.Telegram.WebApp.ready()
    window.Telegram.WebApp.expand?.()
}