import {
    fruitStreak,
    gameData,
    isAnimating, isBothStatsZero, isCoinPopping,
    lastFedItem, nextTutorialStep, FatPlayCount,
    showHunger, showStatus, showTongue, tutorialStep, clickLimit, ZeroPlayCount, isTutorialCompleted, maxLives,
    lifeStage, scale

}
    from "@/scripts/useGameStore.js";
import '@/scripts/stats.js'
import {cartItemsList, currentFoodItem, currentIndex, removeFromCart} from "@/scripts/basket.js";
import {foodList} from "@/scripts/objectItems.js";
import {addExp} from "@/scripts/level.js";
import {toggleSleep} from "@/scripts/stats.js";
import {ref, watch} from "vue";
import {incrementTaskProgress} from "@/scripts/dealyTasks.js";
import i18n from "@/scripts/locales/i18n.js";

export const comboClicks = ref(0)     // Счетчик кликов подряд
export const comboMultiplier = ref(1) // Текущий множитель (1, 5, 10, 20)
export const comboAnimKey = ref(0);
export const isComboAnimating = ref(false);
export const coinAnimKey = ref(0)
export const isCoinAnimating = ref(false)
export const sunAnimating = ref(false)
export const pupilOffset = ref({x: 0, y: 0})
export const isEditing = ref(false);

let lastFatTime = 0
const FAT_COOLDOWN = 10000 // 10 секунд // Таймер сброса комбо
let comboHideTimer = null
let sunHideTimer = null

let coinHideTimer = null
let lookResetTimer = null;

let lastClickTime = 0;
let fastClickStreak = 0;
let lastAutoclickAlertTime = 0;
const CLICK_COOLDOWN = 45; // ~22 клика/сек
const FAST_STREAK_LIMIT = 4; // срабатывает только при серии быстрых кликов подряд
const AUTOCLICK_ALERT_COOLDOWN = 2000;

const MAX_TOUCH_FINGERS = 3; // Не более 3 пальцев за один раз
const recentFedItems = ref([])
const COMBO5_OVER_STORAGE_KEY = "is_combo_5_over";
const COMBO5_ACTIVE_UNTIL_KEY = "combo5_active_until"; // когда isCombo5Over станет true (если ждём на 5x)
const COMBO5_EXPIRE_AT_KEY = "combo5_expire_at";       // когда isCombo5Over станет false (после активации)
const COMBO5_DURATION_MS = 20000;

function readBoolStorage(key) {
    try {
        return localStorage.getItem(key) === "true";
    } catch (e) {
        return false;
    }
}

function writeBoolStorage(key, val) {
    try {
        localStorage.setItem(key, String(Boolean(val)));
    } catch (e) {
    }
}

function readTimeStorage(key) {
    try {
        const n = Number(localStorage.getItem(key));
        return Number.isFinite(n) && n > 0 ? n : 0;
    } catch (e) {
        return 0;
    }
}

function writeTimeStorage(key, ts) {
    try {
        if (ts > 0) {
            localStorage.setItem(key, String(ts));
        } else {
            localStorage.removeItem(key);
        }
    } catch (e) {
    }
}

export const isCombo5Over = ref(readBoolStorage(COMBO5_OVER_STORAGE_KEY));

let activateTimeout = null;
let expireTimeout = null;

function clearActivateTimeout() {
    if (activateTimeout) {
        clearTimeout(activateTimeout);
        activateTimeout = null;
    }
}

function clearExpireTimeout() {
    if (expireTimeout) {
        clearTimeout(expireTimeout);
        expireTimeout = null;
    }
}

export function setCombo5Over(value) {
    const next = Boolean(value);
    isCombo5Over.value = next;
    writeBoolStorage(COMBO5_OVER_STORAGE_KEY, next);
}

// Запускает 20-секундный отсчёт до выключения (isCombo5Over -> false)
function startExpireCountdown(delayMs = COMBO5_DURATION_MS) {
    clearExpireTimeout();
    const delay = Math.max(0, delayMs);
    const expireAt = Date.now() + delay;
    writeTimeStorage(COMBO5_EXPIRE_AT_KEY, expireAt);

    expireTimeout = setTimeout(() => {
        expireTimeout = null;
        setCombo5Over(false);
        writeTimeStorage(COMBO5_EXPIRE_AT_KEY, 0);
    }, delay);
}

// Запускает 20-секундный отсчёт на 5x до включения (isCombo5Over -> true)
function startActivateCountdown(delayMs = COMBO5_DURATION_MS) {
    clearActivateTimeout();
    const delay = Math.max(0, delayMs);
    const activeUntil = Date.now() + delay;
    writeTimeStorage(COMBO5_ACTIVE_UNTIL_KEY, activeUntil);

    activateTimeout = setTimeout(() => {
        activateTimeout = null;
        writeTimeStorage(COMBO5_ACTIVE_UNTIL_KEY, 0);

        if (comboMultiplier.value === 5 && !isCombo5Over.value) {
            setCombo5Over(true);
            startExpireCountdown(COMBO5_DURATION_MS);
        }
    }, delay);
}

// Восстановление после перезагрузки страницы
(function restoreCombo5State() {
    const now = Date.now();
    const expireAt = readTimeStorage(COMBO5_EXPIRE_AT_KEY);
    const activeUntil = readTimeStorage(COMBO5_ACTIVE_UNTIL_KEY);

    if (isCombo5Over.value) {
        if (expireAt > 0) {
            const left = expireAt - now;
            if (left > 0) {
                startExpireCountdown(left);
            } else {
                setCombo5Over(false);
                writeTimeStorage(COMBO5_EXPIRE_AT_KEY, 0);
            }
        } else {
            // Если флаг true, но времени сброса нет — запускаем стандартные 20 сек на сброс
            startExpireCountdown(COMBO5_DURATION_MS);
        }
        return;
    }

    // Если isCombo5Over сейчас false, проверяем, шёл ли отсчёт 20 сек на 5x
    if (activeUntil > 0) {
        const left = activeUntil - now;
        if (left > 0) {
            startActivateCountdown(left);
        } else if (comboMultiplier.value === 5) {
            setCombo5Over(true);
            startExpireCountdown(COMBO5_DURATION_MS);
        } else {
            writeTimeStorage(COMBO5_ACTIVE_UNTIL_KEY, 0);
        }
    }
})();

// Следим за множителем только для старта/отмены таймера активации на 5x
watch(
    () => comboMultiplier.value,
    (mult) => {
        if (mult === 5) {
            if (!isCombo5Over.value && !activateTimeout) {
                startActivateCountdown(COMBO5_DURATION_MS);
            }
        } else {
            clearActivateTimeout();
            writeTimeStorage(COMBO5_ACTIVE_UNTIL_KEY, 0);
        }
    }
);

export function otherFeedPet(foodId) {
    const targetId = foodId || cartItemsList.value[currentIndex.value]?.id
    const foodItem = foodList.find(item => item.id === targetId)
    lastFedItem.value = currentFoodItem.value

    if (foodItem && gameData.cart[targetId] > 0) {
        // 👇 Используем общую функцию списания
        removeFromCart(targetId)
        addCoin(1)
        addExp(20)
        // if (foodId === "pipe") {
        //     // gameData.isDrunk = true
        //     gameData.addictionStreak = Math.min(3, gameData.addictionStreak + 1)
        //     gameData.lastAddictionTime = Math.floor(Date.now() / 1000)
        //     if (gameData.addictionStreak >= 2) {
        //         gameData.sick = true
        //     }
        //     if (gameData.addictionStreak >= 3 || gameData.sick) {
        //         isLosingLife()
        //     }
        //
        //     if (drunkTimer) {
        //         clearTimeout(drunkTimer)
        //     }
        //
        //     gameData.energy = Math.min(100, gameData.energy + 80)
        // }


        if (foodId === "life_serum") {
            gameData.lives = Math.min(maxLives.value, gameData.lives + 1)
            showStatus('lifeGain')
        }
        if (foodId === "health_serum") {
            gameData.sick = false
            fruitStreak.value = 0
        }

        if (foodId === "energy_serum") {

            gameData.energy = Math.min(100, gameData.energy + 100)
        }


    }
}


export function feedPet(foodId) {
    const targetId = foodId || cartItemsList.value[currentIndex.value]?.id
    const foodItem = foodList.find(item => item.id === targetId)
    if (!foodItem || gameData.cart[targetId] <= 0) return
    if (tutorialStep.value === 3) {
        gameData.stinky = true
        nextTutorialStep()

    }
    // 1. Считаем, сколько раз это блюдо встречалось в последних приемах пищи
    const sameFoodCountInHistory = recentFedItems.value.filter(id => id === targetId).length
    const randomLimit = Math.floor(Math.random() * 2) + 2 // Например, от 2 до 3 раз
    let becameFatNow = false
    ZeroPlayCount.value = 0;
    // Если блюдо уже часто встречалось в недавней истории и питомец достаточно сыт
    if (sameFoodCountInHistory >= randomLimit && gameData.foodLevel >= 50) {
        showTongue.value = true
        setTimeout(() => {
            showTongue.value = false
        }, 800)
        return false
    }
    // 1. Проверка по шкале сытости (100%)
    if (gameData.foodLevel >= 95) {
        if (foodItem.subcategory === 'fruits') {
            if (!gameData.isFat || gameData.fatCount >= 100) {
                showTongue.value = true
                setTimeout(() => {
                    showTongue.value = false
                }, 800)
                return
            }

            if (gameData.isFat) {
                FatPlayCount.value = 0
                gameData.fatCount = Math.min(100, gameData.fatCount + 30)
            }
        } else {
            // Обычная еда
            if (!gameData.isFat) {
                // Если НЕ был толстым — становимся толстым
                gameData.fatCount = 30
                FatPlayCount.value = 0
                gameData.isFat = true
                becameFatNow = true
            } else {
                // Если УЖЕ был толстым и ест обычную еду — забираем жизнь
                isLosingLife()
            }
        }
    }

    // 2. Если питомец согласился съесть — добавляем ID в историю и ограничиваем размер (например, помним последние 5 блюд)
    recentFedItems.value.push(targetId)
    if (recentFedItems.value.length > 5) {
        recentFedItems.value.shift() // Удаляем самое старое блюдо
    }

    // 3. Основная логика кормления
    removeFromCart(targetId)
    incrementTaskProgress('feed', 1)
    const oldFoodLevel = gameData.foodLevel
    const oldEnergy = gameData.energy
    gameData.foodLevel = Math.min(100, gameData.foodLevel + (lifeStage.value === 'kid' ? (foodItem.foodGain * 2) : foodItem.foodGain))
    const actualGain = gameData.foodLevel - oldFoodLevel
    let actualEnergyGain = 0
    if (foodItem.energyGain) {
        gameData.energy = Math.min(100, gameData.energy + foodItem.energyGain)
        actualEnergyGain = gameData.energy - oldEnergy
    }
    gameData.feedCount += 1
    if (isTutorialCompleted.value) {
        addCoin(1)
    }

    addExp(20)
    showStatus('feed', {fedItemId: foodId, actualGain, actualEnergyGain})

    if (gameData.feedCount >= Math.floor(Math.random() * (10 - 8 + 1)) + 8) {
        gameData.stinky = true
        gameData.feedCount = 0
    }

    // Флаг, чтобы отследить, стал ли он толстым именно на этом шаге


    // 2. Проверяем обычный стрик еды
    if (gameData.foodStreak >= 2 && !gameData.isFat) {
        gameData.isFat = true
        becameFatNow = true
    }

    // 3. Логика фруктов (лечение)
    // if (foodItem.subcategory === 'fruits') {
    //     if (gameData.sick) {
    //         fruitStreak.value++
    //         if (fruitStreak.value >= 10) {
    //             gameData.sick = false
    //             fruitStreak.value = 0
    //             addCoin(20)
    //         }
    //     }
    // }

    // 4. Проверка кулдауна (если стал толстым прямо сейчас)
    if (becameFatNow) {
        const now = Date.now()

        if (lastFatTime > 0 && (now - lastFatTime < FAT_COOLDOWN)) {
            gameData.sick = true
        }

        lastFatTime = now
    }
}

// export function energyFullShow() {
//     if (hideTrackerTimer) return
//
//     energyFull.value = true
//     const prevCloudShow = cloudShow.value
//     cloudShow.value = true
//
//     hideTrackerTimer = setTimeout(() => {
//         energyFull.value = false
//         if (!prevCloudShow) {
//             cloudShow.value = false
//         }
//         hideTrackerTimer = null
//     }, 2000)
// }

export function goSleep() {
    // 🛡️ Если питомец уже спит, мы ВСЕГДА разрешаем нажать кнопку, чтобы разбудить его
    if (gameData.sleep) {
        toggleSleep()
        return
    }

    // Если не спит, проверяем правила для укладывания
    if (gameData.energy < 80) {
        if (!showHunger.value) {
            toggleSleep()
        }
    }
}


export function finishEditing() {
    if (!gameData.name || !gameData.name.trim()) {
        gameData.name = '';
    }
    isEditing.value = false;
}

export const isUserLooking = ref(false); // Флаг: пользователь держит/ведет палец


// scripts/actions.js

export function updateEyeLook(event) {
    if (!event) return;

    isUserLooking.value = true;

    // Считываем позицию из touch или из mouse/pointer события
    const touch = (event.touches && event.touches.length > 0)
        ? event.touches[0]
        : (event.changedTouches && event.changedTouches.length > 0)
            ? event.changedTouches[0]
            : event;

    if (!touch || touch.clientX === undefined) return;

    // Находим главный контейнер игры по селектору или берем экран
    const gameCanvas = document.querySelector('.w-\\[300px\\]') || document.body;
    const rect = gameCanvas.getBoundingClientRect();

    const clickX = touch.clientX - rect.left;
    const clickY = touch.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const deltaX = clickX - centerX;
    const deltaY = clickY - centerY;

    const maxOffset = 1.3; // Амплитуда смещения зрачков

    const pupilX = Math.max(-maxOffset, Math.min(maxOffset, (deltaX / centerX) * maxOffset));
    const pupilY = Math.max(-maxOffset, Math.min(maxOffset, (deltaY / centerY) * maxOffset));

    pupilOffset.value = {x: pupilX, y: pupilY};
}

export function resetEyeLook(delay = 1000) {
    if (lookResetTimer) clearTimeout(lookResetTimer);

    lookResetTimer = setTimeout(() => {
        pupilOffset.value = {x: 0, y: 0};
        isUserLooking.value = false; // Возвращаем возможность рандомного взгляда
    }, delay);
}

// export function handleMultiTouch(event) {
//     if (isEditing.value) {
//         finishEditing();
//     }
//     if (event.cancelable) {
//         event.preventDefault();
//     }
//
//     lastTouchTime = now;
//     let touchCount = 1;
//     if (event && event.touches && event.touches.length > 0) {
//         touchCount = Math.min(event.touches.length, MAX_TOUCH_FINGERS);
//     }
//
//
//     let x = 160;
//     let y = 135;
//
//     if (event) {
//         const rect = event.currentTarget?.getBoundingClientRect();
//         const touch = event.touches && event.touches.length > 0 ? event.touches[0] : event;
//         if (rect && touch) {
//             x = (touch.clientX - rect.left) / scale.value;
//             y = (touch.clientY - rect.top) / scale.value;
//         }
//     }
//
//     // Обновляем позицию зрачков при нажатии
//     updateEyeLook(event);
//     resetEyeLook(1200);
//
//     // 💥 3. Вызываем spawnHeart С УЧЕТОМ количества разрешенных пальцев
//     // for (let i = 0; i < touchCount; i++) {
//     //     // Добавляем небольшое случайное смещение для каждого пальца, чтобы спавн сердечек выглядел естественно
//     //     const offsetX = x + (i > 0 ? (Math.random() - 0.5) * 30 : 0);
//     //     const offsetY = y + (i > 0 ? (Math.random() - 0.5) * 30 : 0);
//     //     spawnHeart(offsetX, offsetY);
//     // }
// }

export function spawnHeart() {
    const now = Date.now();
    const delta = lastClickTime > 0 ? now - lastClickTime : Infinity;
    lastClickTime = now;

    if (delta < CLICK_COOLDOWN) {
        fastClickStreak++;
        if (fastClickStreak >= FAST_STREAK_LIMIT) {
            if (now - lastAutoclickAlertTime >= AUTOCLICK_ALERT_COOLDOWN) {
                lastAutoclickAlertTime = now;
                alert(i18n.global.t('many_clicks'));
            }
            return;
        }
    } else {
        fastClickStreak = 0;
    }
    lastClickTime = now;

    let x = 160, y = lifeStage.value === 'adult' ? 110 : 135

    if (!isTutorialCompleted.value && tutorialStep.value !== 4) {
        return;
    }
    if (gameData.isGameOver) {
        return;
    }
    if (gameData.level <= 1) {
        return;
    }
    if (tutorialStep.value === 4) {
        if (gameData.clickCounter > 10) nextTutorialStep()
    }

    if (tutorialStep.value === 6 || tutorialStep.value === 7) {
        return
    }
    if (gameData.level > 1 && isTutorialCompleted.value) {
        comboClicks.value++;
    }
    if (isCombo5Over.value) {
        startExpireCountdown(COMBO5_DURATION_MS)
        if (gameData.energy > 0) {
            gameData.energy -= 1
            triggerEnergyAnimation()
        } else {
            if (gameData.foodLevel > 1) {
                gameData.foodLevel -= 1
                triggerFoodAnimation()
            }
        }

    }

    incrementTaskProgress('click', 1)
    if (comboHideTimer) clearTimeout(comboHideTimer)
    if (sunHideTimer) clearTimeout(sunHideTimer)

    if (!gameData.sleep) {
        sunAnimating.value = true
        sunHideTimer = setTimeout(() => {
            sunAnimating.value = false
        }, 800)
    }

    gameData.sleep = false
    gameData.clickCounter++


    addFun(0.01)
    // const coinInterval = isBothStatsZero.value ? 3 : 2
    const coinAmount = 1 * comboMultiplier.value
    if (gameData.clickCounter % 2 !== 0) {
        addCoin(coinAmount, x, y)
    }
    const expAmount = comboMultiplier.value >= 2 ? 1 * comboMultiplier.value : 1

    if (gameData.clickCounter % 2 === 0) {
        addExp(expAmount, x, y)
    }

    if (isBothStatsZero.value) {
        console.log(ZeroPlayCount.value)
        console.log(clickLimit)
        ZeroPlayCount.value++
        if ((clickLimit - ZeroPlayCount.value) === 10) {
            alert(i18n.global.t('pet_in_danger'))
        }
        // Лимит кликов, когда оба показателя на 0
        if (ZeroPlayCount.value >= clickLimit) {
            isLosingLife();
            ZeroPlayCount.value = 0; // Сбрасываем счётчик для следующей жизни
        }

        // return; // Прерываем выполнение (монеты, опыт и комбо не начисляются)
    } else {
        // Если хотя бы один показатель выше 0 — штрафной счётчик обнуляется
        ZeroPlayCount.value = 0;
    }


    if (comboClicks.value >= 150) {
        comboMultiplier.value = 5
    } else if (comboClicks.value >= 100) {
        comboMultiplier.value = 3
    } else if (comboClicks.value >= 50) {
        comboMultiplier.value = 2
    } else {
        comboMultiplier.value = 1
    }

    comboAnimKey.value++


    comboHideTimer = setTimeout(() => {
        isComboAnimating.value = false
    }, 800)

    // 3. Передаем координаты в addCoin


    // if (!isBothStatsZero.value) addExp(expAmount, x, y)

    // const cost = isBadMood.value ? 0.02 : 0.01
    // gameData.energy = Math.max(0, gameData.energy - cost)
    // gameData.foodLevel = Math.max(0, gameData.foodLevel - cost)


}

export function addFun(amount = 1) {
    if (!gameData.isGameOver) gameData.funLevel = Math.min(100, gameData.funLevel + amount);

}

export function addCoin(coins = 1, x = 160, y = 135) {
    if (coinHideTimer) clearTimeout(coinHideTimer)

    // Передаем фиксированную пачку из 5 визуальных монеток и координаты клика
    triggerCoinAnimation(coins, x, y)
    isCoinPopping.value = true
    setTimeout(() => {
        isCoinPopping.value = false

    }, 200)
    isCoinAnimating.value = true
    coinAnimKey.value++

    coinHideTimer = setTimeout(() => {
        isCoinAnimating.value = false
    }, 500)

    gameData.coins += coins

    isAnimating.value = true
    setTimeout(() => {
        isAnimating.value = false
    }, 5000)
}

export const Clean = (event) => {
    let x = 160;
    let y = 135;

    if (event) {
        if (typeof event.stopPropagation === 'function') {
            event.stopPropagation();
        }

        const gameCanvas = document.querySelector('.w-\\[320px\\]') || document.body;
        const rect = gameCanvas.getBoundingClientRect();

        const touch = (event.touches && event.touches.length > 0)
            ? event.touches[0]
            : (event.changedTouches && event.changedTouches.length > 0)
                ? event.changedTouches[0]
                : event;

        if (touch && touch.clientX !== undefined) {
            x = (touch.clientX - rect.left) / scale.value;
            y = (touch.clientY - rect.top) / scale.value;
        }
    }

    // ❌ УБРАЛИ: gameData.isPooped = false;
    // Теперь Clean только начисляет награду и спавнит монеты в точке клика

    addCoin(5, x, y);
    addExp(5, x, y);
};

export function isLosingLife() {
    gameData.lives = Math.max(0, gameData.lives - 1)
    showStatus('losingLife')
}

export const activeCoins = ref([])
export const activeExp = ref([])
export const activeEnergy = ref([])
export const activeFood = ref([])

export function triggerCoinAnimation(count = 5, startX = 160, startY = 135) {
    // 🛡️ Ограничиваем визуальное количество монеток до 10 штук за раз
    const visualCount = Math.min(count, 5)
    const id = Date.now() + Math.random()

    const coins = Array.from({length: visualCount}, (_, i) => ({
        id: `${id}-${i}`,
        x: startX + (visualCount > 1 ? (Math.random() - 0.5) * 40 : 0),
        y: startY + (visualCount > 1 ? (Math.random() - 0.5) * 20 : 0),
        delay: i * 0.04
    }))
    if (activeCoins.value.length > 15) {
        // Если на экране висит уже 15 пачек, удаляем самую старую
        activeCoins.value.shift()
    }
    activeCoins.value.push({id, coins})

    setTimeout(() => {
        activeCoins.value = activeCoins.value.filter(c => c.id !== id)
    }, 1000)
}

export function triggerExpAnimation(count = 5, startX = 160, startY = 135) {
    // 🛡️ Ограничиваем визуальное количество опыта до 8 штук за раз
    const visualCount = Math.min(count, 5)
    const id = Date.now() + Math.random()

    // const offsetY = 0
    // const offsetX = -25

    const exp = Array.from({length: visualCount}, (_, i) => ({
        id: `${id}-${i}`,
        x: (startX) + (visualCount > 1 ? (Math.random() - 0.5) * 40 : 0),
        y: (startY) + (visualCount > 1 ? (Math.random() - 0.5) * 20 : 0),
        delay: i * 0.04
    }))
    if (activeExp.value.length > 15) {
        activeExp.value.shift()
    }
    activeExp.value.push({id, exp})

    setTimeout(() => {
        activeExp.value = activeExp.value.filter(c => c.id !== id)
    }, 1000)
}

export function triggerEnergyAnimation(count = 1, startX = 160, startY = 135) {
    // 🛡️ Ограничиваем визуальное количество опыта до 8 штук за раз
    const visualCount = Math.min(count, 5)
    const id = Date.now() + Math.random()

    // const offsetY = 0
    // const offsetX = -25

    const exp = Array.from({length: visualCount}, (_, i) => ({
        id: `${id}-${i}`,
        x: (startX) + (visualCount > 1 ? (Math.random() - 0.5) * 40 : 0),
        y: (startY) + (visualCount > 1 ? (Math.random() - 0.5) * 20 : 0),
        delay: i * 0.04
    }))
    if (activeEnergy.value.length > 15) {
        activeEnergy.value.shift()
    }
    activeEnergy.value.push({id, exp})

    setTimeout(() => {
        activeEnergy.value = activeEnergy.value.filter(c => c.id !== id)
    }, 1000)
}

export function triggerFoodAnimation(count = 1, startX = 160, startY = 135) {
    // 🛡️ Ограничиваем визуальное количество опыта до 8 штук за раз
    const visualCount = Math.min(count, 5)
    const id = Date.now() + Math.random()

    // const offsetY = 0
    // const offsetX = -25

    const exp = Array.from({length: visualCount}, (_, i) => ({
        id: `${id}-${i}`,
        x: (startX) + (visualCount > 1 ? (Math.random() - 0.5) * 40 : 0),
        y: (startY) + (visualCount > 1 ? (Math.random() - 0.5) * 20 : 0),
        delay: i * 0.04
    }))
    if (activeFood.value.length > 15) {
        activeFood.value.shift()
    }
    activeFood.value.push({id, exp})

    setTimeout(() => {
        activeFood.value = activeFood.value.filter(c => c.id !== id)
    }, 1000)
}