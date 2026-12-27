import axios from 'axios'
import {API_URL, tgId} from "@/scripts/api.js"
import {addCoin} from "@/scripts/actions.js"
import {addExp} from "@/scripts/level.js"
import {computed, ref, watch} from "vue"
import {gameData} from "@/scripts/useGameStore.js"

export const isClaimingStreak = ref(false)
export const remainingStreakSeconds = ref(0)
let countdownTimer = null

export function syncStreakCountdown(seconds) {
    remainingStreakSeconds.value = Math.max(0, Number(seconds) || 0)
    if (countdownTimer) {
        clearInterval(countdownTimer)
        countdownTimer = null
    }
    if (remainingStreakSeconds.value <= 0) return

    countdownTimer = setInterval(() => {
        if (remainingStreakSeconds.value > 1) {
            remainingStreakSeconds.value -= 1
        } else {
            remainingStreakSeconds.value = 0
            gameData.canClaimStreak = true
            clearInterval(countdownTimer)
            countdownTimer = null
        }
    }, 1000)
}

watch(
    () => gameData.streakResetSeconds,
    (val) => {
        syncStreakCountdown(val)
    },
    {immediate: true}
)

export const formattedStreakTimer = computed(() => {
    const total = remainingStreakSeconds.value
    const h = String(Math.floor(total / 3600)).padStart(2, '0')
    const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
    const s = String(total % 60).padStart(2, '0')
    return `${h}:${m}:${s}`
})

export const canClaimStreak = computed(() => Boolean(gameData.canClaimStreak))

export const STREAK_REWARDS = [
    {day: 1, coins: 100, exp: 30},
    {day: 2, coins: 250, exp: 45},
    {day: 3, coins: 380, exp: 60},
    {day: 4, coins: 500, exp: 80},
    {day: 5, coins: 1500, exp: 110},
    {day: 6, coins: 2000, exp: 150},
    {day: 7, coins: 3000, exp: 250},
]

function getTodayStr() {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}

export const currentStreak = computed(() => gameData.login_streak || 0)

// export const currentStreakReward = computed(() => {
//     const idx = ((Math.max(1, currentStreak.value) - 1) % STREAK_REWARDS.length)
//     return STREAK_REWARDS[idx]
// })

export async function claimStreakReward() {
    if (isClaimingStreak.value || !canClaimStreak.value) return
    isClaimingStreak.value = true

    try {
        const {data} = await axios.post(`${API_URL}/pet/claim-streak/${tgId}`)
        if (data.success) {
            gameData.login_streak = data.streak
            gameData.streak_claimed_date = data.streak_claimed_date
            gameData.canClaimStreak = Boolean(data.can_claim_streak)
            gameData.streakResetSeconds = Math.max(0, Number(data.streak_reset_in_seconds) || 0)
            if (typeof data.coins_left === 'number') {
                gameData.coins = data.coins_left
            } else {
                addCoin(data.reward)
            }
            addExp(data.exp)
        }
        return data
    } catch (e) {
        console.error('Ошибка получения награды за стрик:', e.response?.data?.detail || e.message)
        return null
    } finally {
        isClaimingStreak.value = false
    }
}
