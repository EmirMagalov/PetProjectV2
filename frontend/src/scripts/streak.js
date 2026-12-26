import {computed, ref} from 'vue'
import axios from 'axios'
import {API_URL, tgId} from "@/scripts/api.js"
import {gameData} from "@/scripts/useGameStore.js"
import {addCoin} from "@/scripts/actions.js"
import {addExp} from "@/scripts/level.js"

export const isClaimingStreak = ref(false)

export const STREAK_REWARDS = [
    {day: 1, coins: 50, exp: 30},
    {day: 2, coins: 80, exp: 45},
    {day: 3, coins: 120, exp: 60},
    {day: 4, coins: 180, exp: 80},
    {day: 5, coins: 250, exp: 110},
    {day: 6, coins: 350, exp: 150},
    {day: 7, coins: 600, exp: 250},
]

function getTodayStr() {
    const now = new Date()
    const y = now.getFullYear()
    const m = String(now.getMonth() + 1).padStart(2, '0')
    const d = String(now.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
}


export const currentStreak = computed(() => gameData.login_streak || 0)

export const canClaimStreak = computed(() => {
    const streak = currentStreak.value
    return streak > 0 && gameData.streak_claimed_date !== getTodayStr()
})


export const currentStreakReward = computed(() => {
    const idx = ((Math.max(1, currentStreak.value) - 1) % STREAK_REWARDS.length)
    return STREAK_REWARDS[idx]
})

export async function claimStreakReward() {
    if (isClaimingStreak.value || !canClaimStreak.value) return
    isClaimingStreak.value = true

    try {
        const {data} = await axios.post(`${API_URL}/pet/claim-streak/${tgId}`)
        if (data.success) {
            gameData.login_streak = data.streak
            gameData.streak_claimed_date = data.streak_claimed_date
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
