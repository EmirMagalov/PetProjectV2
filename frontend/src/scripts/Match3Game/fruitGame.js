import {ref, computed, nextTick, watch} from 'vue'
import {gameData} from "@/scripts/useGameStore.js";
import {addCoin, addFun} from "@/scripts/actions.js";
import {addExp} from "@/scripts/level.js";
import {syncToBackend} from "@/scripts/api.js";
import {APP_VERSION} from "@/scripts/imageVersion.js";

// =====================================================================
// 1. КОНФИГУРАЦИЯ И КОНСТАНТЫ УРОВНЕЙ
// =====================================================================
const LEVEL_CONFIG = {
    GRID_8X8_INTERVAL: 11,      // Каждые N уровней — сетка 8х8
    JELLY_INTERVAL: 4,          // Каждые N уровней — варенье
    SHAPE_INTERVAL: 10,         // Каждые N уровней — фигурные уровни
    CHAINS_START_LEVEL: 11,     // С какого уровня появляются цепи
    STONES_START_LEVEL: 10,     // С какого уровня появляются камни
}

const CANDIES = [
    '/food/banana.webp',
    '/food/apple.webp',
    '/food/watermelon.webp',
    '/food/strawberry.webp',
    '/food/grape.webp',
    '/food/pomegranate.webp',
    '/food/orange.webp',
]

export const rainbowImage = `/food/dragonfruit.webp?v=${APP_VERSION}`
export const obstacleImage = `/gamePlay/a_crate_of_fruit.webp?v=${APP_VERSION}`
export const stoneImage = `/gamePlay/ice_cube.webp?v=${APP_VERSION}`
export const kivanoImage = `/food/kivano.webp?v=${APP_VERSION}`
export const lemonImage = `/food/lemon.webp?v=${APP_VERSION}`
export const durianImage = `/food/durian.webp?v=${APP_VERSION}`

const JELLY_IMAGES = [
    '/food/banana_jam.webp',
    '/food/strawberry_jam.webp'
]

// =====================================================================
// 2. РЕАКТИВНЫЕ СОСТОЯНИЯ И ГЛОБАЛЬНЫЕ ПЕРЕМЕННЫЕ ИГРЫ
// =====================================================================
let nextId = 1
let calculatedMoves = 0
let startX = 0
let startY = 0

export const currentLevel = ref(gameData.match3Level)
export const level = computed(() => currentLevel.value)

export const lockedGridSize = ref(null)
export const score = ref(0)
export const moves = ref(10)
export const board = ref([])

export const isProcessing = ref(false)
export const isLevelPassed = ref(false)
export const isShuffling = ref(false)
export let isVictoryTriggered = false
export const isGameOver = ref(false)
export const gameState = ref('MENU') // 'MENU' | 'PLAYING' | 'GAMEOVER'

export const levelButtonsRef = []
export const flyingKivano = ref(null)
export const activeCell = ref(null)

export const activeBadgeText = ref('')
export const activeBadgeColor = ref('text-pink-300')
export const activeBadgeShadow = ref('0 4px 15px rgba(236, 72, 153, 0.6)')
export const badgeKey = ref(0)
export const flyingRainbow = ref(null)
let lastShownBadgeText = ''

// =====================================================================
// 3. РАЗМЕРЫ СЕТКИ И АДАПТИВНОСТЬ ПОЛЯ
// =====================================================================
export const gridSize = computed(() => {
    return (level.value > 0 && level.value % LEVEL_CONFIG.GRID_8X8_INTERVAL === 0 && level.value % LEVEL_CONFIG.SHAPE_INTERVAL !== 0) ? 8 : 6
})

export const gridRows = computed(() => {
    if (lockedGridSize.value) return lockedGridSize.value.rows;
    const shape = getLevelShape(level.value);
    return shape.rows || gridSize.value;
})

export const gridCols = computed(() => {
    if (lockedGridSize.value) return lockedGridSize.value.cols;
    const shape = getLevelShape(level.value);
    return shape.cols || gridSize.value;
})

export const boardPixelSize = ref(360)

export const cellStep = computed(() => {
    const usable = boardPixelSize.value - 16
    return Math.floor(usable / gridSize.value)
})

export const cellSize = computed(() => Math.max(28, cellStep.value - 2))

export const gridOffsetX = computed(() => {
    const totalWidth = gridCols.value * cellStep.value
    return Math.max(0, (boardPixelSize.value - 16 - totalWidth) / 2)
})

export const gridOffsetY = computed(() => {
    const totalHeight = gridRows.value * cellStep.value
    return Math.max(0, (boardPixelSize.value - 16 - totalHeight) / 2)
})

export function updateBoardSize() {
    const maxAllowed = Math.min(window.innerWidth - 24, 440)
    const minAllowed = 280
    boardPixelSize.value = Math.max(minAllowed, Math.floor(maxAllowed))
}

// =====================================================================
// 4. ВЫЧИСЛЯЕМЫЕ СВОЙСТВА ДОСКИ И ЦЕЛИ УРОВНЯ
// =====================================================================
export const isJellyLevel = computed(() =>
    level.value > 0 &&
    level.value % LEVEL_CONFIG.JELLY_INTERVAL === 0 &&
    level.value % LEVEL_CONFIG.SHAPE_INTERVAL !== 0
)

export const remainingObstacles = computed(() => {
    let count = 0
    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const cell = board.value[r]?.[c]
            if (cell) {
                if (isJellyLevel.value && cell.jelly > 0) count++
                else if (!isJellyLevel.value && cell.obstacle) count++
            }
        }
    }
    return count
})

export const remainingChains = computed(() => {
    let count = 0
    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const cell = board.value[r]?.[c]
            if (cell && cell.chained) count++
        }
    }
    return count
})

export const remainingTargets = computed(() => {
    if (isJellyLevel.value) {
        let count = 0
        for (let r = 0; r < gridRows.value; r++) {
            for (let c = 0; c < gridCols.value; c++) {
                if (board.value[r]?.[c]?.jelly > 0) count++
            }
        }
        return count
    }
    return remainingObstacles.value + remainingChains.value
})

export const flatBoard = computed(() => {
    const list = []
    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const cell = board.value[r]?.[c]
            if (cell !== null && cell !== undefined) {
                list.push({...cell, r, c})
            }
        }
    }
    return list
})

const levelTargetScore = computed(() => {
    const thresholds = calculateLevelThresholds(level.value, moves.value || calculatedMoves);
    return thresholds.threeStars;
})

export const levelProgressPercent = computed(() => {
    if (!levelTargetScore.value) return 0;
    const percent = (score.value / levelTargetScore.value) * 100;
    return Math.min(100, Math.max(0, percent));
})

// =====================================================================
// 5. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// =====================================================================
function createCell(
    type = null,
    obstacle = null,
    isRainbow = false,
    isKivano = false,
    isLemon = false,
    isDurian = false,
    unbreakable = false,
    chained = false,
    jelly = 0,
    jellyImage = null,
    dropOffset = 0
) {
    return {
        id: nextId++,
        type,
        obstacle,
        isRainbow,
        isKivano,
        isLemon,
        isDurian,
        unbreakable,
        chained,
        jelly,
        jellyImage,
        dropOffset
    }
}

function getLevelShape(lvl) {
    if (lvl > 0 && lvl % LEVEL_CONFIG.GRID_8X8_INTERVAL === 0 && lvl % LEVEL_CONFIG.SHAPE_INTERVAL !== 0) {
        return {type: 'rect', rows: 8, cols: 8}
    }
    if (lvl % LEVEL_CONFIG.SHAPE_INTERVAL === 0) {
        const shapeId = ((lvl / LEVEL_CONFIG.SHAPE_INTERVAL) - 1) % 6
        switch (shapeId) {
            case 0: return {type: 'romance', rows: 6, cols: 6}
            case 1: return {type: 'pyramid', rows: 6, cols: 6}
            case 2: return {type: 'hourglass', rows: 6, cols: 6}
            case 3: return {type: 'cross', rows: 6, cols: 6}
            case 4: return {type: 'heart', rows: 6, cols: 6}
            case 5: return {type: 'skull', rows: 6, cols: 6}
            default: return {type: 'romance', rows: 6, cols: 6}
        }
    }
    return {type: 'rect', rows: 6, cols: 6}
}

function isInsideShape(r, c, shape) {
    if (shape.type === 'rect') return r < shape.rows && c < shape.cols
    if (shape.type === 'romance') {
        const center = 2.5;
        return Math.abs(r - center) + Math.abs(c - center) <= 3.2;
    }
    if (shape.type === 'pyramid') {
        const mid = 2.5
        const widthAtRow = r * 0.7 + 1.2
        return c >= mid - widthAtRow && c <= mid + widthAtRow
    }
    if (shape.type === 'hourglass') {
        if (r === 0 || r === 5) return c >= 0 && c <= 5
        if (r === 1 || r === 4) return c >= 1 && c <= 4
        return c >= 2 && c <= 3
    }
    if (shape.type === 'cross') return (r >= 1 && r <= 4) || (c >= 1 && c <= 4)
    if (shape.type === 'heart') {
        if (r === 0) return (c === 1 || c === 2 || c === 3 || c === 4)
        if (r >= 1 && r <= 5) return c >= 0 && c <= 5
        if (r === 3) return c >= 1 && c <= 4
        if (r === 4) return c >= 2 && c <= 3
        if (r === 5) return c === 2 || c === 3
    }
    if (shape.type === 'skull') {
        if (r === 0) return c >= 1 && c <= 4
        if (r === 1 || r === 2) return c >= 0 && c <= 5
        if (r >= 3 && r <= 5) return c >= 1 && c <= 4
    }
    return true
}

function calculateLevelThresholds(lvl, totalMoves) {
    const baseScorePerMove = 60;
    const effectiveMoves = Math.min(totalMoves, 20) + Math.max(0, (totalMoves - 20) * 0.3);
    const minScore = effectiveMoves * baseScorePerMove;
    return {
        oneStar: Math.round(minScore * 0.25),
        twoStars: Math.round(minScore * 0.55),
        threeStars: Math.round(minScore * 0.85)
    };
}

function calculateStars(lvl, currentScore, totalMoves) {
    const thresholds = calculateLevelThresholds(lvl, totalMoves);
    if (currentScore >= thresholds.threeStars) return 3;
    if (currentScore >= thresholds.twoStars) return 2;
    return 1;
}

export function earned_exp() {
    return Math.max(1, Math.floor(gameData.level + (score.value / 200)))
}

export function earned_coins() {
    return Math.max(100, Math.floor(gameData.level + (score.value / 10)))
}

export function showFloatingBadge(text, colorClass = 'text-pink-300', shadowStyle = '0 4px 15px rgba(236, 72, 153, 0.6)') {
    if (activeBadgeText.value === text || lastShownBadgeText === text) return
    activeBadgeText.value = text
    activeBadgeColor.value = colorClass
    activeBadgeShadow.value = shadowStyle
    badgeKey.value++
    lastShownBadgeText = text
    setTimeout(() => {
        if (activeBadgeText.value === text) {
            activeBadgeText.value = ''
        }
    }, 1800)
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
}

function findCellById(targetId) {
    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const cell = board.value[r]?.[c]
            if (cell && cell.id === targetId) return {r, c, cell}
        }
    }
    return null
}

function collectBoostSnapshot(cell, r, c, excludeId = null) {
    if (!cell || cell.id === excludeId) return null
    if (cell.isKivano) return {id: cell.id, kind: 'kivano', r, c, type: cell.type}
    if (cell.isLemon) return {id: cell.id, kind: 'lemon', r, c, type: cell.type}
    if (cell.isDurian) return {id: cell.id, kind: 'durian', r, c, type: cell.type}
    if (cell.isRainbow) return {id: cell.id, kind: 'rainbow', r, c, type: cell.type || CANDIES[0]}
    return null
}

async function runChainQueue(queue, triggeredIds) {
    for (const item of queue) {
        if (!item || triggeredIds.has(item.id)) continue
        const found = findCellById(item.id)
        if (!found) continue

        triggeredIds.add(item.id)
        if (item.kind === 'kivano') await activateKivano(found.r, found.c, {skipGravity: true, triggeredIds})
        else if (item.kind === 'lemon') await activateLemon(found.r, found.c, {skipGravity: true, triggeredIds})
        else if (item.kind === 'durian') await activateDurian(found.r, found.c, {skipGravity: true, triggeredIds})
        else if (item.kind === 'rainbow') await processRainbowActivation(item.type, {r: found.r, c: found.c}, {skipGravity: true, triggeredIds})
    }
}

// =====================================================================
// 6. УПРАВЛЕНИЕ ЖИЗНЕННЫМ ЦИКЛОМ УРОВНЯ
// =====================================================================
export function startGame() {
    gameState.value = 'PLAYING'
    initLevel()
}

async function triggerVictory() {
    if (isVictoryTriggered) return
    isVictoryTriggered = true
    lockedGridSize.value = {rows: gridRows.value, cols: gridCols.value}

    const leftoverMoves = Math.max(0, moves.value)
    const moveBonusScore = leftoverMoves * 150
    const finalScoreForStars = score.value + moveBonusScore

    addCoin(earned_coins())
    addExp(earned_exp())
    addFun(10)

    const earnedStars = calculateStars(level.value, finalScoreForStars, moves.value || calculatedMoves)
    if (!gameData.match3_stars) gameData.match3_stars = {}
    const previousStars = gameData.match3_stars[level.value] || 0
    if (earnedStars > previousStars) gameData.match3_stars[level.value] = earnedStars

    try {
        await syncToBackend()
    } catch (error) {
        console.error(error)
    }

    setTimeout(() => {
        isLevelPassed.value = true
        isProcessing.value = false
        if (currentLevel.value) {
            if (currentLevel.value >= gameData.match3Level) gameData.match3Level++
            currentLevel.value++
        } else {
            showFloatingBadge("match3.great_job", "text-yellow-300", "0 4px 15px rgba(234, 179, 8, 0.6)")
        }
    }, 1000)
}

function triggerGameOver() {
    setTimeout(() => {
        isGameOver.value = true
        gameState.value = 'GAMEOVER'
        isProcessing.value = false
    }, 1000)
}

export function selectLevel(lvl) {
    if (lvl > gameData.match3Level) return
    currentLevel.value = lvl
    gameState.value = 'MENU'
    initLevel()
}

export function scrollToCurrentLevel() {
    nextTick(() => {
        const activeBtn = levelButtonsRef[level.value]
        if (activeBtn) {
            activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' })
        }
    })
}

watch(level, () => { scrollToCurrentLevel() })

function initLevel() {
    isLevelPassed.value = false
    isVictoryTriggered = false
    isGameOver.value = false
    score.value = 0
    activeCell.value = null
    flyingKivano.value = null
    lockedGridSize.value = null
    activeBadgeText.value = ''
    lastShownBadgeText = ''

    const shape = getLevelShape(level.value)
    gridRows.value = shape.rows || gridSize.value
    gridCols.value = shape.cols || gridSize.value

    let tempBoard = []
    let targetObstaclesCount = 0
    let targetStones = 0
    let targetChains = 0
    let safetyLoopCounter = 0

    do {
        safetyLoopCounter++
        if (safetyLoopCounter > 100) break

        const currentMaxSize = gridSize.value
        tempBoard = Array.from({length: currentMaxSize}, (_, r) =>
            Array.from({length: currentMaxSize}, (_, c) => {
                if (r >= gridRows.value || c >= gridCols.value || !isInsideShape(r, c, shape)) {
                    return null
                }
                return createCell(null, null)
            })
        )

        if (level.value >= LEVEL_CONFIG.STONES_START_LEVEL && level.value % LEVEL_CONFIG.SHAPE_INTERVAL !== 0 && !isJellyLevel.value) {
            let spawnedStones = 0
            const minStones = 2
            const maxStonesLimit = gridSize.value === 8 ? 8 : 6
            targetStones = Math.min(maxStonesLimit, minStones + Math.floor((level.value - LEVEL_CONFIG.STONES_START_LEVEL) / 3))

            while (spawnedStones < targetStones) {
                const r = Math.floor(Math.random() * gridRows.value)
                const c = Math.floor(Math.random() * gridCols.value)
                const cell = tempBoard[r]?.[c]
                if (cell && !cell.obstacle && !cell.unbreakable) {
                    cell.unbreakable = true
                    cell.type = null
                    spawnedStones++
                }
            }
        }

        if (isJellyLevel.value) {
            const jellyWave = Math.floor(level.value / LEVEL_CONFIG.JELLY_INTERVAL)
            const jellyRowsCount = Math.min(gridRows.value - 2, jellyWave)
            const startRow = gridRows.value - jellyRowsCount

            for (let r = startRow; r < gridRows.value; r++) {
                for (let c = 0; c < gridCols.value; c++) {
                    const cell = tempBoard[r]?.[c]
                    if (cell && !cell.unbreakable) {
                        cell.jelly = 1
                        cell.type = null
                        cell.jellyImage = JELLY_IMAGES[Math.floor(Math.random() * JELLY_IMAGES.length)]
                    }
                }
            }
        } else {
            const minObstacles = 3
            const maxGlobalLimit = gridSize.value === 8 ? 12 : 8
            targetObstaclesCount = Math.min(maxGlobalLimit, minObstacles + Math.floor(Math.max(0, level.value - 1) / 2))

            let spawned = 0
            while (spawned < targetObstaclesCount) {
                const r = Math.floor(Math.random() * gridRows.value)
                const c = Math.floor(Math.random() * gridCols.value)
                const cell = tempBoard[r]?.[c]
                if (cell && !cell.obstacle && !cell.unbreakable) {
                    cell.obstacle = true
                    cell.type = null
                    spawned++
                }
            }
        }

        for (let r = 0; r < gridRows.value; r++) {
            for (let c = 0; c < gridCols.value; c++) {
                const cell = tempBoard[r]?.[c]
                if (cell && !cell.obstacle && !cell.unbreakable && cell.jelly === 0 && !cell.type) {
                    cell.type = CANDIES[Math.floor(Math.random() * CANDIES.length)]
                }
            }
        }

        if (level.value >= LEVEL_CONFIG.CHAINS_START_LEVEL && !isJellyLevel.value) {
            const maxChainsLimit = gridSize.value === 8 ? 8 : 5
            targetChains = Math.min(maxChainsLimit, 2 + Math.floor((level.value - LEVEL_CONFIG.CHAINS_START_LEVEL) / 2))

            let spawnedChains = 0
            let chainAttempts = 0
            while (spawnedChains < targetChains && chainAttempts < 100) {
                chainAttempts++
                const r = Math.floor(Math.random() * gridRows.value)
                const c = Math.floor(Math.random() * gridCols.value)
                const cell = tempBoard[r]?.[c]
                if (cell && !cell.obstacle && !cell.unbreakable && !cell.jelly && !cell.chained && cell.type) {
                    cell.chained = true
                    spawnedChains++
                }
            }
        }

        const initialMatchCheck = findMatchGroups(tempBoard)
        const hasNoInitialMatches =
            initialMatchCheck.matches.length === 0 &&
            initialMatchCheck.fiveInRowMatches.length === 0 &&
            initialMatchCheck.fourInRowMatches.length === 0 &&
            initialMatchCheck.squareMatches.length === 0 &&
            initialMatchCheck.lShapeMatches.length === 0

        if (hasNoInitialMatches && hasValidMoves(tempBoard)) {
            break
        }
    } while (true)

    board.value = tempBoard

    const activeStones = level.value >= LEVEL_CONFIG.STONES_START_LEVEL
        ? Math.min(6, 2 + Math.floor((level.value - LEVEL_CONFIG.STONES_START_LEVEL) / 3))
        : 0
    const activeChains = level.value >= LEVEL_CONFIG.CHAINS_START_LEVEL
        ? Math.min(5, 2 + Math.floor((level.value - LEVEL_CONFIG.CHAINS_START_LEVEL) / 2))
        : 0

    calculatedMoves = Math.ceil(
        20 +
        (targetObstaclesCount * 1.3) +
        (activeStones * 1.5) +
        (activeChains * 1.5) +
        (isJellyLevel.value ? 4 : 0)
    )
    moves.value = calculatedMoves

    shuffleBoardIfDeadlock()
}

export function nextLevelOrRestart() {
    gameState.value = 'PLAYING'
    initLevel()
}

export function restartLevel() {
    if (gameData.coins < 50) return
    gameData.coins -= 50
    initLevel()
}

// =====================================================================
// 7. ЛОГИКА ВВОДА И СВАПОВ
// =====================================================================
export function onTouchStart(e, r, c) {
    if (isProcessing.value || isLevelPassed.value || isShuffling.value || moves.value <= 0) return
    const cell = board.value[r]?.[c]
    if (!cell || cell.chained || cell.jelly > 0 || cell.obstacle) return
    const touch = e.touches[0]
    startX = touch.clientX
    startY = touch.clientY
    activeCell.value = {r, c}
}

export function onTouchMove(e) {
    if (!activeCell.value || isProcessing.value || isShuffling.value) return
    e.preventDefault()
}

export async function onTouchEnd(e) {
    if (!activeCell.value || isProcessing.value || isShuffling.value) return
    const touch = e.changedTouches[0]
    await evaluateSwipe(touch.clientX - startX, touch.clientY - startY)
}

export function onMouseDown(e, r, c) {
    if (isProcessing.value || isLevelPassed.value || isShuffling.value || moves.value <= 0) return
    const cell = board.value[r]?.[c]
    if (!cell || cell.chained || cell.jelly > 0 || cell.obstacle) return
    startX = e.clientX
    startY = e.clientY
    activeCell.value = {r, c}
    window.addEventListener('mouseup', onMouseUp)
}

export async function onMouseUp(e) {
    window.removeEventListener('mouseup', onMouseUp)
    if (!activeCell.value || isProcessing.value || isShuffling.value) return
    await evaluateSwipe(e.clientX - startX, e.clientY - startY)
}

async function evaluateSwipe(diffX, diffY) {
    const threshold = 15
    const {r, c} = activeCell.value

    if (Math.abs(diffX) < threshold && Math.abs(diffY) < threshold) {
        activeCell.value = null
        return
    }

    let targetR = r, targetC = c
    if (Math.abs(diffX) > Math.abs(diffY)) {
        targetC = diffX > 0 ? c + 1 : c - 1
    } else {
        targetR = diffY > 0 ? r + 1 : r - 1
    }

    activeCell.value = null

    if (targetR >= 0 && targetR < gridRows.value && targetC >= 0 && targetC < gridCols.value) {
        const cell1 = board.value[r]?.[c]
        const cell2 = board.value[targetR]?.[targetC]
        const isMovable1 = cell1 && !cell1.obstacle && cell1.jelly === 0 && !cell1.unbreakable && !cell1.chained &&
            (cell1.type || cell1.isRainbow || cell1.isKivano || cell1.isLemon || cell1.isDurian)
        const isEmptyOrMovable2 = cell2 && !cell2.obstacle && cell2.jelly === 0 && !cell2.unbreakable && !cell2.chained

        if (isMovable1 && isEmptyOrMovable2) {
            await trySwap(r, c, targetR, targetC)
        }
    }
}

function swapCellObjects(r1, c1, r2, c2) {
    const temp = board.value[r1][c1]
    board.value[r1][c1] = board.value[r2][c2]
    board.value[r2][c2] = temp
}

// =====================================================================
// 8. ПРОВЕРКА ХОДОВ, МАТЧЕЙ И ПЕРЕМЕШИВАНИЕ
// =====================================================================
function hasValidMoves(currentBoard) {
    const rows = gridRows.value
    const cols = gridCols.value

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = currentBoard[r]?.[c]
            if (!cell || cell.obstacle || cell.jelly > 0 || cell.unbreakable || cell.chained || (!cell.type && !cell.isRainbow && !cell.isKivano && !cell.isLemon && !cell.isDurian)) continue

            const directions = [{dr: 0, dc: 1}, {dr: 1, dc: 0}]
            for (const dir of directions) {
                const nr = r + dir.dr
                const nc = c + dir.dc
                if (nr >= rows || nc >= cols) continue

                const neighbor = currentBoard[nr]?.[nc]
                if (!neighbor || neighbor.obstacle || neighbor.jelly > 0 || neighbor.unbreakable || neighbor.chained || (!neighbor.type && !neighbor.isRainbow && !neighbor.isKivano && !neighbor.isLemon && !neighbor.isDurian)) continue

                const tempType = cell.type
                const tempRainbow = cell.isRainbow
                const tempKivano = cell.isKivano
                const tempLemon = cell.isLemon
                const tempDurian = cell.isDurian

                cell.type = neighbor.type
                cell.isRainbow = neighbor.isRainbow
                cell.isKivano = neighbor.isKivano
                cell.isLemon = neighbor.isLemon
                cell.isDurian = neighbor.isDurian

                neighbor.type = tempType
                neighbor.isRainbow = tempRainbow
                neighbor.isKivano = tempKivano
                neighbor.isLemon = tempLemon
                neighbor.isDurian = tempDurian

                const matchCheck = findMatchGroups(currentBoard)
                const hasMatch =
                    matchCheck.matches.length > 0 ||
                    matchCheck.fiveInRowMatches.length > 0 ||
                    matchCheck.fourInRowMatches.length > 0 ||
                    matchCheck.squareMatches.length > 0 ||
                    matchCheck.lShapeMatches.length > 0 ||
                    neighbor.isKivano || cell.isKivano ||
                    neighbor.isRainbow || cell.isRainbow ||
                    neighbor.isLemon || cell.isLemon ||
                    neighbor.isDurian || cell.isDurian

                neighbor.type = cell.type
                neighbor.isRainbow = cell.isRainbow
                neighbor.isKivano = cell.isKivano
                neighbor.isLemon = cell.isLemon
                neighbor.isDurian = cell.isDurian

                cell.type = tempType
                cell.isRainbow = tempRainbow
                cell.isKivano = tempKivano
                cell.isLemon = tempLemon
                cell.isDurian = tempDurian

                if (hasMatch) return true
            }
        }
    }
    return false
}

async function shuffleBoardIfDeadlock() {
    let safetyCounter = 0

    while (!hasValidMoves(board.value) && safetyCounter < 50) {
        safetyCounter++
        isShuffling.value = true

        const candyItems = []
        for (let r = 0; r < gridRows.value; r++) {
            for (let c = 0; c < gridCols.value; c++) {
                const cell = board.value[r]?.[c]
                if (cell && !cell.obstacle && cell.jelly === 0 && !cell.unbreakable && !cell.chained && (cell.type || cell.isRainbow || cell.isKivano || cell.isLemon || cell.isDurian)) {
                    candyItems.push({
                        type: cell.type,
                        isRainbow: cell.isRainbow,
                        isKivano: cell.isKivano,
                        isLemon: cell.isLemon,
                        isDurian: cell.isDurian
                    })
                }
            }
        }

        for (let i = candyItems.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [candyItems[i], candyItems[j]] = [candyItems[j], candyItems[i]]
        }

        let index = 0
        for (let r = 0; r < gridRows.value; r++) {
            for (let c = 0; c < gridCols.value; c++) {
                const cell = board.value[r]?.[c]
                if (cell && !cell.obstacle && cell.jelly === 0 && !cell.unbreakable && !cell.chained && (cell.type || cell.isRainbow || cell.isKivano || cell.isLemon || cell.isDurian)) {
                    const item = candyItems[index++]
                    if (item) {
                        board.value[r][c] = {
                            ...cell,
                            id: nextId++,
                            ...item
                        }
                    }
                }
            }
        }
    }

    if (isShuffling.value) {
        showFloatingBadge("match3.juicing", "text-amber-300", "0 4px 15px rgba(245, 158, 11, 0.6)")
        await sleep(400)
        isShuffling.value = false
    }

    const checkAfterShuffle = findMatchGroups(board.value)
    if (
        checkAfterShuffle.matches.length > 0 ||
        checkAfterShuffle.fiveInRowMatches.length > 0 ||
        checkAfterShuffle.fourInRowMatches.length > 0 ||
        checkAfterShuffle.squareMatches.length > 0 ||
        checkAfterShuffle.lShapeMatches.length > 0
    ) {
        isProcessing.value = true
        await processMatchesAndDrop()
    } else if (!hasValidMoves(board.value)) {
        initLevel()
    }
}

function findMatchGroups(currentBoard, swappedCoords = null) {
    const allMatchedCoords = new Set()
    const fiveInRowMatches = []
    const fourInRowMatches = []
    const squareMatches = []
    const lShapeMatches = []
    const rows = gridRows.value
    const cols = gridCols.value

    // Квадраты 2x2 (Кивано)
    for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
            const cell1 = currentBoard[r]?.[c]
            const cell2 = currentBoard[r]?.[c + 1]
            const cell3 = currentBoard[r + 1]?.[c]
            const cell4 = currentBoard[r + 1]?.[c + 1]

            if (
                cell1 && cell2 && cell3 && cell4 &&
                cell1.type &&
                cell1.type === cell2.type &&
                cell1.type === cell3.type &&
                cell1.type === cell4.type &&
                !cell1.isRainbow && !cell2.isRainbow && !cell3.isRainbow && !cell4.isRainbow &&
                !cell1.isKivano && !cell2.isKivano && !cell3.isKivano && !cell4.isKivano &&
                !cell1.isLemon && !cell2.isLemon && !cell3.isLemon && !cell4.isLemon &&
                !cell1.isDurian && !cell2.isDurian && !cell3.isDurian && !cell4.isDurian &&
                !cell1.obstacle && !cell2.obstacle && !cell3.obstacle && !cell4.obstacle &&
                cell1.jelly === 0 && cell2.jelly === 0 && cell3.jelly === 0 && cell4.jelly === 0 &&
                !cell1.unbreakable && !cell2.unbreakable && !cell3.unbreakable && !cell4.unbreakable &&
                !cell1.chained && !cell2.chained && !cell3.chained && !cell4.chained
            ) {
                const coords = [{r, c}, {r, c: c + 1}, {r: r + 1, c}, {r: r + 1, c: c + 1}]
                if (swappedCoords && !coords.some(coord => swappedCoords.some(sw => sw.r === coord.r && sw.c === coord.c))) {
                    continue
                }
                squareMatches.push({coords, center: {r, c}})
                coords.forEach(coord => allMatchedCoords.add(`${coord.r},${coord.c}`))
            }
        }
    }

    // Горизонтальные линии
    for (let r = 0; r < rows; r++) {
        let c = 0
        while (c < cols) {
            const currentCell = currentBoard[r]?.[c]
            if (!currentCell || currentCell.isRainbow || currentCell.isKivano || currentCell.isLemon || currentCell.isDurian || currentCell.obstacle || currentCell.jelly > 0 || currentCell.unbreakable || currentCell.chained || !currentCell.type) {
                c++
                continue
            }
            let length = 1
            while (c + length < cols) {
                const nextCell = currentBoard[r]?.[c + length]
                if (!nextCell || nextCell.type !== currentCell.type || nextCell.isRainbow || nextCell.isKivano || nextCell.isLemon || nextCell.isDurian || nextCell.obstacle || nextCell.jelly > 0 || nextCell.unbreakable || nextCell.chained) {
                    break
                }
                length++
            }
            if (length >= 3) {
                const matchCoords = []
                for (let i = 0; i < length; i++) matchCoords.push({r, c: c + i})
                const validMatch = !swappedCoords || matchCoords.some(coord => swappedCoords.some(sw => sw.r === coord.r && sw.c === coord.c))
                if (validMatch) {
                    matchCoords.forEach(coord => allMatchedCoords.add(`${coord.r},${coord.c}`))
                    if (length >= 5) fiveInRowMatches.push({coords: matchCoords, center: {r, c: c + 2}})
                    else if (length === 4) fourInRowMatches.push({coords: matchCoords, center: {r, c: c + 1}})
                }
            }
            c += length
        }
    }

    // Вертикальные линии
    for (let c = 0; c < cols; c++) {
        let r = 0
        while (r < rows) {
            const currentCell = currentBoard[r]?.[c]
            if (!currentCell || currentCell.isRainbow || currentCell.isKivano || currentCell.isLemon || currentCell.isDurian || currentCell.obstacle || currentCell.jelly > 0 || currentCell.unbreakable || currentCell.chained || !currentCell.type) {
                r++
                continue
            }
            let length = 1
            while (r + length < rows) {
                const nextCell = currentBoard[r + length]?.[c]
                if (!nextCell || nextCell.type !== currentCell.type || nextCell.isRainbow || nextCell.isKivano || nextCell.isLemon || nextCell.isDurian || nextCell.obstacle || nextCell.jelly > 0 || nextCell.unbreakable || nextCell.chained) {
                    break
                }
                length++
            }
            if (length >= 3) {
                const matchCoords = []
                for (let i = 0; i < length; i++) matchCoords.push({r: r + i, c})
                const validMatch = !swappedCoords || matchCoords.some(coord => swappedCoords.some(sw => sw.r === coord.r && sw.c === coord.c))
                if (validMatch) {
                    matchCoords.forEach(coord => allMatchedCoords.add(`${coord.r},${coord.c}`))
                    if (length >= 5) fiveInRowMatches.push({coords: matchCoords, center: {r: r + 2, c}})
                    else if (length === 4) fourInRowMatches.push({coords: matchCoords, center: {r: r + 1, c}})
                }
            }
            r += length
        }
    }

    // T/L-формы (Лимон)
    const checkedLShapeCenters = new Set()
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = currentBoard[r]?.[c]
            if (!cell || !cell.type || cell.isRainbow || cell.isKivano || cell.isLemon || cell.isDurian || cell.obstacle || cell.jelly > 0 || cell.unbreakable || cell.chained) continue

            const hCoords = [{r, c}]
            for (let cc = c + 1; cc < cols && currentBoard[r][cc]?.type === cell.type && !currentBoard[r][cc]?.isRainbow && !currentBoard[r][cc]?.obstacle && currentBoard[r][cc]?.jelly === 0 && !currentBoard[r][cc]?.unbreakable && !currentBoard[r][cc]?.chained; cc++) hCoords.push({r, c: cc})
            for (let cc = c - 1; cc >= 0 && currentBoard[r][cc]?.type === cell.type && !currentBoard[r][cc]?.isRainbow && !currentBoard[r][cc]?.obstacle && currentBoard[r][cc]?.jelly === 0 && !currentBoard[r][cc]?.unbreakable && !currentBoard[r][cc]?.chained; cc--) hCoords.push({r, c: cc})

            const vCoords = [{r, c}]
            for (let rr = r + 1; rr < rows && currentBoard[rr][c]?.type === cell.type && !currentBoard[rr][c]?.isRainbow && !currentBoard[rr][c]?.obstacle && currentBoard[rr][c]?.jelly === 0 && !currentBoard[rr][c]?.unbreakable && !currentBoard[rr][c]?.chained; rr++) vCoords.push({r: rr, c})
            for (let rr = r - 1; rr >= 0 && currentBoard[rr][c]?.type === cell.type && !currentBoard[rr][c]?.isRainbow && !currentBoard[rr][c]?.obstacle && currentBoard[rr][c]?.jelly === 0 && !currentBoard[rr][c]?.unbreakable && !currentBoard[rr][c]?.chained; rr--) vCoords.push({r: rr, c})

            if (hCoords.length >= 3 && vCoords.length >= 3) {
                const uniqueMap = new Map()
                ;[...hCoords, ...vCoords].forEach(coord => uniqueMap.set(`${coord.r},${coord.c}`, coord))
                const coords = Array.from(uniqueMap.values())

                if (swappedCoords && !coords.some(coord => swappedCoords.some(sw => sw.r === coord.r && sw.c === coord.c))) {
                    continue
                }

                const shapeKey = coords.map(coord => `${coord.r},${coord.c}`).sort().join(';')
                if (checkedLShapeCenters.has(shapeKey)) continue
                checkedLShapeCenters.add(shapeKey)

                let centerCoord = {r, c}
                if (swappedCoords) {
                    const swappedInside = coords.find(coord => swappedCoords.some(sw => sw.r === coord.r && sw.c === coord.c))
                    if (swappedInside) centerCoord = swappedInside
                }

                lShapeMatches.push({coords, center: centerCoord})
                coords.forEach(coord => allMatchedCoords.add(`${coord.r},${coord.c}`))
            }
        }
    }

    const matches = Array.from(allMatchedCoords).map(str => {
        const [r, c] = str.split(',').map(Number)
        return {r, c}
    })

    return {matches, fiveInRowMatches, fourInRowMatches, squareMatches, lShapeMatches}
}

// =====================================================================
// 9. АКТИВАЦИЯ БУСТОВ И СВАПЫ
// =====================================================================
function collectRainbowPositions(currentBoard, usedIds = new Set()) {
    const list = []
    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const cell = currentBoard[r]?.[c]
            if (cell?.isRainbow && !usedIds.has(cell.id)) {
                list.push({r, c, id: cell.id})
            }
        }
    }
    return list
}

function pickRandomBoardFruitType(usedTypes = new Set()) {
    const allTypes = []
    const unusedTypes = []

    for (let r = 0; r < gridRows.value; r++) {
        for (let c = 0; c < gridCols.value; c++) {
            const candidate = board.value[r]?.[c]
            if (
                candidate?.type &&
                !candidate.obstacle &&
                candidate.jelly === 0 &&
                !candidate.unbreakable &&
                !candidate.chained
            ) {
                allTypes.push(candidate.type)
                if (!usedTypes.has(candidate.type)) {
                    unusedTypes.push(candidate.type)
                }
            }
        }
    }

    const pool = unusedTypes.length > 0 ? unusedTypes : allTypes
    if (pool.length > 0) {
        return pool[Math.floor(Math.random() * pool.length)]
    }
    return CANDIES[Math.floor(Math.random() * CANDIES.length)]
}

async function trySwap(r1, c1, r2, c2) {
    isProcessing.value = true

    const cell1 = board.value[r1][c1]
    const cell2 = board.value[r2][c2]

    const isCell1Boost = cell1.isRainbow || cell1.isKivano || cell1.isLemon || cell1.isDurian
    const isCell2Boost = cell2.isRainbow || cell2.isKivano || cell2.isLemon || cell2.isDurian

    if (isCell1Boost && isCell2Boost) {
        moves.value--

        swapCellObjects(r1, c1, r2, c2)
        await sleep(200)

        const u1 = board.value[r1]?.[c1]
        const u2 = board.value[r2]?.[c2]

        // Спец-кейс: 2, 3, 4, 5+ драгонфруктов в комбо
        if (u1?.isRainbow && u2?.isRainbow) {
            showFloatingBadge("match3.juicy_explosion", "text-[#66FF66]", "0 4px 15px rgba(6, 182, 212, 0.6)")

            const triggeredIds = new Set([u1.id, u2.id])
            const usedFruitTypes = new Set()

            const firstType = pickRandomBoardFruitType(usedFruitTypes)
            usedFruitTypes.add(firstType)
            await processRainbowActivation(firstType, {r: r1, c: c1}, {skipGravity: true, triggeredIds})

            const secondType = pickRandomBoardFruitType(usedFruitTypes)
            usedFruitTypes.add(secondType)
            const secondPos = findCellById(u2.id) || {r: r2, c: c2}
            await processRainbowActivation(secondType, {r: secondPos.r, c: secondPos.c}, {skipGravity: true, triggeredIds})

            let safety = 0
            while (safety < 20) {
                safety++
                const extraRainbows = collectRainbowPositions(board.value, triggeredIds)
                if (extraRainbows.length === 0) break

                const nextRainbow = extraRainbows[0]
                triggeredIds.add(nextRainbow.id)

                const fruitType = pickRandomBoardFruitType(usedFruitTypes)
                usedFruitTypes.add(fruitType)

                await processRainbowActivation(fruitType, {r: nextRainbow.r, c: nextRainbow.c}, {skipGravity: true, triggeredIds})
            }

            await sleep(200)
            applyGravityAndSpawn()
            await sleep(400)
            await processMatchesAndDrop()
            finishTurnChecks()
            return
        }

        const triggeredIds = new Set()
        const queue = []
        if (u1) {
            const snap1 = collectBoostSnapshot(u1, r1, c1)
            if (snap1) queue.push(snap1)
        }
        if (u2) {
            const snap2 = collectBoostSnapshot(u2, r2, c2)
            if (snap2) queue.push(snap2)
        }

        await runChainQueue(queue, triggeredIds)

        await sleep(200)
        applyGravityAndSpawn()
        await sleep(400)
        await processMatchesAndDrop()
        finishTurnChecks()
        return
    }

    const wasDurian1 = cell1.isDurian, wasDurian2 = cell2.isDurian
    const wasRainbow1 = cell1.isRainbow, wasRainbow2 = cell2.isRainbow
    const wasLemon1 = cell1.isLemon, wasLemon2 = cell2.isLemon
    const wasKivano1 = cell1.isKivano, wasKivano2 = cell2.isKivano

    swapCellObjects(r1, c1, r2, c2)
    await sleep(200)

    const groupCheck = findMatchGroups(board.value)
    const hasMatchedFigure =
        groupCheck.matches.length > 0 ||
        groupCheck.fiveInRowMatches.length > 0 ||
        groupCheck.fourInRowMatches.length > 0 ||
        groupCheck.squareMatches.length > 0 ||
        groupCheck.lShapeMatches.length > 0

    if (hasMatchedFigure) {
        moves.value--
        await processMatchesAndDrop()

        let boostPos = null
        let boostType = null
        for (let r = 0; r < gridRows.value; r++) {
            for (let c = 0; c < gridCols.value; c++) {
                const cell = board.value[r]?.[c]
                if (!cell) continue
                if ((wasDurian1 || wasDurian2) && cell.isDurian) { boostPos = {r, c}; boostType = 'durian'; break }
                if ((wasRainbow1 || wasRainbow2) && cell.isRainbow) { boostPos = {r, c}; boostType = 'rainbow'; break }
                if ((wasLemon1 || wasLemon2) && cell.isLemon) { boostPos = {r, c}; boostType = 'lemon'; break }
                if ((wasKivano1 || wasKivano2) && cell.isKivano) { boostPos = {r, c}; boostType = 'kivano'; break }
            }
            if (boostPos) break
        }

        if (boostPos && boostType) {
            if (boostType === 'durian') await activateDurian(boostPos.r, boostPos.c)
            else if (boostType === 'rainbow') {
                const targetType = board.value[boostPos.r]?.[boostPos.c]?.type || pickRandomBoardFruitType()
                showFloatingBadge("match3.juicy_explosion", "text-[#66FF66]", "0 4px 15px rgba(6, 182, 212, 0.6)")
                await processRainbowActivation(targetType, boostPos)
            } else if (boostType === 'lemon') await activateLemon(boostPos.r, boostPos.c)
            else if (boostType === 'kivano') await activateKivano(boostPos.r, boostPos.c)
        }

        await processMatchesAndDrop()
        finishTurnChecks()
        return
    }

    const updatedCell1 = board.value[r1][c1]
    const updatedCell2 = board.value[r2][c2]

    let rainbowActivated = false
    let targetFruitType = null

    const isEmptyFreeCell = (cell) =>
        cell &&
        !cell.obstacle &&
        cell.jelly === 0 &&
        !cell.unbreakable &&
        !cell.chained &&
        !cell.isRainbow &&
        !cell.isKivano &&
        !cell.isLemon &&
        !cell.isDurian

    if (updatedCell1.isRainbow && isEmptyFreeCell(updatedCell2)) {
        rainbowActivated = true
        targetFruitType = updatedCell2.type || pickRandomBoardFruitType()
    } else if (updatedCell2.isRainbow && isEmptyFreeCell(updatedCell1)) {
        rainbowActivated = true
        targetFruitType = updatedCell1.type || pickRandomBoardFruitType()
    }

    if (rainbowActivated) {
        moves.value--
        showFloatingBadge("match3.juicy_explosion", "text-[#66FF66]", "0 4px 15px rgba(6, 182, 212, 0.6)")
        const rainbowPosCoord = updatedCell2.isRainbow ? {r: r2, c: c2} : {r: r1, c: c1}
        await processRainbowActivation(targetFruitType || pickRandomBoardFruitType(), rainbowPosCoord)
        await processMatchesAndDrop()
        finishTurnChecks()
        return
    }

    const isUpdatedCell1Boost = updatedCell1.isRainbow || updatedCell1.isKivano || updatedCell1.isLemon || updatedCell1.isDurian
    const isUpdatedCell2Boost = updatedCell2.isRainbow || updatedCell2.isKivano || updatedCell2.isLemon || updatedCell2.isDurian

    if (isUpdatedCell1Boost || isUpdatedCell2Boost) {
        moves.value--
        if (updatedCell1.isLemon) await activateLemon(r1, c1)
        else if (updatedCell1.isKivano) await activateKivano(r1, c1)
        else if (updatedCell1.isDurian) await activateDurian(r1, c1)
        else if (updatedCell2.isLemon) await activateLemon(r2, c2)
        else if (updatedCell2.isKivano) await activateKivano(r2, c2)
        else if (updatedCell2.isDurian) await activateDurian(r2, c2)

        await processMatchesAndDrop()
        finishTurnChecks()
        return
    }

    await sleep(200)
    swapCellObjects(r1, c1, r2, c2)
    finishTurnChecks()
}

function finishTurnChecks() {
    if (remainingTargets.value === 0) {
        triggerVictory()
        isProcessing.value = false
        return
    }
    if (moves.value <= 0 && remainingTargets.value > 0) {
        triggerGameOver()
        isProcessing.value = false
        return
    }
    isProcessing.value = false
}

async function activateDurian(r, c, opts = {}) {
    const {skipGravity = false, triggeredIds = new Set()} = opts
    const rows = gridRows.value
    const cols = gridCols.value
    const sourceCell = board.value[r]?.[c]
    if (sourceCell) triggeredIds.add(sourceCell.id)

    showFloatingBadge("match3.durian_blast", "text-amber-500", "0 4px 15px rgba(217, 119, 6, 0.6)")

    const affectedCoords = new Set()
    for (let row = r - 2; row <= r + 2; row++) {
        for (let col = c - 2; col <= c + 2; col++) {
            if (row >= 0 && row < rows && col >= 0 && col < cols) affectedCoords.add(`${row},${col}`)
        }
    }

    const chainQueue = []
    const targetsToDamage = new Set()
    const cellsToBreakChain = new Set()

    affectedCoords.forEach(str => {
        const [row, col] = str.split(',').map(Number)
        const cell = board.value[row]?.[col]
        if (!cell) return

        const snap = collectBoostSnapshot(cell, row, col, sourceCell?.id)
        if (snap && !triggeredIds.has(snap.id)) {
            chainQueue.push(snap)
        }

        if (isJellyLevel.value && cell.jelly > 0) targetsToDamage.add(`${row},${col}`)
        else if (!isJellyLevel.value && cell.obstacle) targetsToDamage.add(`${row},${col}`)
        if (cell.chained) cellsToBreakChain.add(`${row},${col}`)
        cell.isBlinking = true
    })

    await sleep(400)

    affectedCoords.forEach(str => {
        const [row, col] = str.split(',').map(Number)
        if (board.value[row]?.[col]) {
            board.value[row][col] = createCell(null, null)
            score.value += 150
        }
    })

    targetsToDamage.forEach(str => {
        const [row, col] = str.split(',').map(Number)
        const cell = board.value[row]?.[col]
        if (cell) {
            if (isJellyLevel.value) cell.jelly = Math.max(0, cell.jelly - 1)
            else cell.obstacle = null
        }
    })

    cellsToBreakChain.forEach(str => {
        const [row, col] = str.split(',').map(Number)
        if (board.value[row]?.[col]) board.value[row][col].chained = false
    })

    await runChainQueue(chainQueue, triggeredIds)

    if (!skipGravity) {
        await sleep(300)
        applyGravityAndSpawn()
        await sleep(400)
    }
}

async function activateLemon(r, c, opts = {}) {
    const {skipGravity = false, triggeredIds = new Set()} = opts
    const rows = gridRows.value
    const cols = gridCols.value
    const sourceCell = board.value[r]?.[c]
    if (sourceCell) triggeredIds.add(sourceCell.id)

    const wavesMap = new Map()
    const affectedCoords = new Set()

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            if (row === r || col === c) {
                const dist = Math.abs(row - r) + Math.abs(col - c)
                affectedCoords.add(`${row},${col}`)
                if (!wavesMap.has(dist)) wavesMap.set(dist, [])
                wavesMap.get(dist).push({r: row, c: col})
            }
        }
    }

    showFloatingBadge("match3.lemon_blast", "text-yellow-300", "0 4px 15px rgba(234, 179, 8, 0.6)")

    const chainQueue = []
    affectedCoords.forEach(str => {
        const [row, col] = str.split(',').map(Number)
        if (row === r && col === c) return
        const cell = board.value[row]?.[col]
        if (!cell) return
        const snap = collectBoostSnapshot(cell, row, col, sourceCell?.id)
        if (snap && !triggeredIds.has(snap.id)) {
            chainQueue.push(snap)
        }
    })

    const sortedDistances = Array.from(wavesMap.keys()).sort((a, b) => a - b)
    for (const dist of sortedDistances) {
        wavesMap.get(dist).forEach(pos => {
            if (board.value[pos.r]?.[pos.c]) {
                board.value[pos.r][pos.c].isLemonWave = true
                board.value[pos.r][pos.c].isBlinking = true
            }
        })
        await sleep(60)
    }

    await sleep(200)

    for (const dist of sortedDistances) {
        wavesMap.get(dist).forEach(pos => {
            const cell = board.value[pos.r]?.[pos.c]
            if (!cell) return
            if ((pos.r === r && pos.c === c) || (!cell.isRainbow && !cell.isKivano && !cell.isLemon && !cell.isDurian)) {
                if (isJellyLevel.value && cell.jelly > 0) cell.jelly = Math.max(0, cell.jelly - 1)
                else if (!isJellyLevel.value && cell.obstacle) cell.obstacle = null
                else board.value[pos.r][pos.c] = createCell(null, null)
                score.value += 100
            }
        })
    }

    await runChainQueue(chainQueue, triggeredIds)

    if (!skipGravity) {
        await sleep(400)
        applyGravityAndSpawn()
        await sleep(400)
    }
}

async function activateKivano(r, c, opts = {}) {
    const {skipGravity = false, triggeredIds = new Set()} = opts
    const rows = gridRows.value
    const cols = gridCols.value
    const sourceCell = board.value[r]?.[c]
    if (sourceCell) triggeredIds.add(sourceCell.id)

    const targets = []
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const cell = board.value[row]?.[col]
            if (!cell) continue
            if (isJellyLevel.value && cell.jelly > 0) targets.push({r: row, c: col, type: 'jelly'})
            else if (!isJellyLevel.value && cell.obstacle) targets.push({r: row, c: col, type: 'obstacle'})
            else if (cell.chained) targets.push({r: row, c: col, type: 'chain'})
            else if (cell.unbreakable) targets.push({r: row, c: col, type: 'stone'})
        }
    }

    board.value[r][c] = createCell(null, null)

    if (targets.length > 0) {
        const target = targets[Math.floor(Math.random() * targets.length)]
        flyingKivano.value = {startX: c, startY: r, endX: target.c, endY: target.r}
        showFloatingBadge("match3.kivano_attack", "text-lime-300", "0 4px 15px rgba(132, 204, 22, 0.6)")
        await sleep(600)
        flyingKivano.value = null

        const targetCell = board.value[target.r]?.[target.c]
        if (targetCell) {
            targetCell.isBlinking = true
            await sleep(450)

            if (target.type === 'chain') {
                targetCell.chained = false
                targetCell.isBlinking = false
                targetCell.id = nextId++
            } else if (target.type === 'stone') {
                targetCell.unbreakable = false
                targetCell.type = null
                targetCell.isBlinking = false
                targetCell.id = nextId++
            } else if (isJellyLevel.value) {
                targetCell.jelly = Math.max(0, targetCell.jelly - 1)
                if (targetCell.jelly === 0) {
                    targetCell.jellyImage = null
                    targetCell.id = nextId++
                }
                targetCell.isBlinking = false
            } else {
                targetCell.obstacle = null
                targetCell.isBlinking = false
                targetCell.id = nextId++
            }
            score.value += 500
        }
    } else {
        showFloatingBadge("match3.juicy_explosion", "text-yellow-300", "0 4px 15px rgba(234, 179, 8, 0.6)")
        await sleep(300)
    }

    if (!skipGravity) {
        applyGravityAndSpawn()
        await sleep(400)
    }
}

async function processRainbowActivation(fruitType, rainbowPos, opts = {}) {
    const {skipGravity = false, triggeredIds = new Set()} = opts
    const rows = gridRows.value
    const cols = gridCols.value
    const targetsToRemove = []

    const sourceCell = board.value[rainbowPos.r]?.[rainbowPos.c]
    if (sourceCell) triggeredIds.add(sourceCell.id)

    if (board.value[rainbowPos.r]?.[rainbowPos.c] !== null) {
        board.value[rainbowPos.r][rainbowPos.c] = createCell(null, null)
    }

    const resolvedFruitType = fruitType || pickRandomBoardFruitType()

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const cell = board.value[r]?.[c]
            if (cell && cell.type === resolvedFruitType && !cell.unbreakable && !cell.chained && !cell.obstacle && cell.jelly === 0) {
                targetsToRemove.push({r, c})
            }
        }
    }

    const chainQueue = []
    let currentPos = {...rainbowPos}

    try {
        for (const target of targetsToRemove) {
            const checkCell = board.value[target.r]?.[target.c]
            if (!checkCell || checkCell.type !== resolvedFruitType) continue

            flyingRainbow.value = {
                startX: currentPos.c,
                startY: currentPos.r,
                endX: target.c,
                endY: target.r
            }

            await sleep(300)
            currentPos = {r: target.r, c: target.c}
            checkCell.isBlinking = true
            board.value[target.r][target.c] = createCell(null, null)

            const neighbors = [
                {r: target.r - 1, c: target.c},
                {r: target.r + 1, c: target.c},
                {r: target.r, c: target.c - 1},
                {r: target.r, c: target.c + 1}
            ]

            neighbors.forEach(n => {
                if (n.r >= 0 && n.r < rows && n.c >= 0 && n.c < cols) {
                    const neighborCell = board.value[n.r]?.[n.c]
                    if (!neighborCell) return
                    const snap = collectBoostSnapshot(neighborCell, n.r, n.c)
                    if (snap && !triggeredIds.has(snap.id)) {
                        chainQueue.push(snap)
                    }
                    if (isJellyLevel.value && neighborCell.jelly > 0) {
                        neighborCell.jelly = Math.max(0, neighborCell.jelly - 1)
                        score.value += 200
                    } else if (!isJellyLevel.value && neighborCell.obstacle) {
                        neighborCell.obstacle = null
                        score.value += 200
                    }
                    if (neighborCell.chained) {
                        neighborCell.chained = false
                        score.value += 200
                    }
                }
            })
        }
    } finally {
        flyingRainbow.value = null
    }

    await runChainQueue(chainQueue, triggeredIds)

    if (!skipGravity) {
        await sleep(100)
        await nextTick()
        await sleep(200)
        applyGravityAndSpawn()
        await sleep(400)
    }
}

// =====================================================================
// 10. ГРАВИТАЦИЯ, ПАДЕНИЕ И ОБРАБОТКА МАТЧЕЙ
// =====================================================================
function applyGravityAndSpawn() {
    const rows = gridRows.value
    const cols = gridCols.value

    for (let c = 0; c < cols; c++) {
        const colCells = []
        const indices = []

        for (let r = 0; r < rows; r++) {
            if (board.value[r]?.[c] !== undefined && board.value[r]?.[c] !== null) {
                indices.push(r)
                colCells.push(board.value[r][c])
            }
        }
        if (indices.length === 0) continue

        // Все элементы (включая варенье, коробки, лёд, цепи и фрукты) падают вниз;
        // пустые клетки сверху заполняются новыми фруктами с dropOffset.
        const fallingItems = colCells.filter(
            cell => cell && (
                cell.type !== null ||
                cell.isRainbow ||
                cell.isKivano ||
                cell.isLemon ||
                cell.isDurian ||
                cell.obstacle ||
                cell.unbreakable ||
                cell.chained ||
                cell.jelly > 0
            )
        )
        const emptyCount = colCells.length - fallingItems.length
        const spawnHeight = emptyCount + 1
        const spawnedCandies = []

        for (let i = 0; i < emptyCount; i++) {
            const randomCandy = CANDIES[Math.floor(Math.random() * CANDIES.length)]
            spawnedCandies.push(
                createCell(
                    randomCandy,
                    null,
                    false,
                    false,
                    false,
                    false,
                    false,
                    false,
                    0,
                    null,
                    spawnHeight
                )
            )
        }

        const newColCells = [...spawnedCandies, ...fallingItems]

        for (let i = 0; i < indices.length; i++) {
            board.value[indices[i]][c] = newColCells[i]
        }
    }
}
async function processMatchesAndDrop() {
    let group = findMatchGroups(board.value)
    const rows = gridRows.value
    const cols = gridCols.value
    let cascadeCount = 0
    let safetyBreak = 0

    try {
        while (
            (group.matches.length > 0 ||
                group.fiveInRowMatches.length > 0 ||
                group.fourInRowMatches.length > 0 ||
                group.squareMatches.length > 0 ||
                group.lShapeMatches.length > 0) &&
            safetyBreak < 50
            ) {
            safetyBreak++
            cascadeCount++

            if (cascadeCount > 1) {
                showFloatingBadge("match3.magnificent", "text-green-500", "0 4px 15px rgba(217, 119, 6, 0.8)")
            }
            score.value +=
                group.matches.length * 30 +
                group.fiveInRowMatches.length * 300 +
                group.fourInRowMatches.length * 150 +
                group.squareMatches.length * 150 +
                group.lShapeMatches.length * 200

            if (group.fiveInRowMatches.length > 0) {
                showFloatingBadge("match3.durian", "text-amber-400", "0 4px 15px rgba(217, 119, 6, 0.6)")
            } else if (group.fourInRowMatches.length > 0) {
                showFloatingBadge("match3.super_fruit", "text-red-400", "0 4px 15px rgba(168, 85, 247, 0.6)")
            } else if (group.lShapeMatches.length > 0) {
                showFloatingBadge("match3.lemon", "text-yellow-300", "0 4px 15px rgba(234, 179, 8, 0.6)")
            } else if (group.squareMatches.length > 0) {
                showFloatingBadge("match3.kivano", "text-lime-300", "0 4px 15px rgba(132, 204, 22, 0.6)")
            }

            const targetsToDamage = new Set()
            const cellsToBreakChain = new Set()
            const durianSpawns = []
            const rainbowSpawns = []
            const kivanoSpawns = []
            const lemonSpawns = []

            const uniqueLShapeMap = new Map()
            group.lShapeMatches.forEach(lShape => {
                const key = lShape.coords.map(coord => `${coord.r},${coord.c}`).sort().join('|')
                uniqueLShapeMap.set(key, lShape.center)
            })
            uniqueLShapeMap.forEach(center => lemonSpawns.push(center))

            const uniqueSquareMap = new Map()
            group.squareMatches.forEach(sq => {
                const key = sq.coords.map(coord => `${coord.r},${coord.c}`).sort().join('|')
                uniqueSquareMap.set(key, sq.center)
            })
            uniqueSquareMap.forEach(center => kivanoSpawns.push(center))

            const uniqueFourMap = new Map()
            group.fourInRowMatches.forEach(four => {
                const key = four.coords.map(coord => `${coord.r},${coord.c}`).sort().join('|')
                uniqueFourMap.set(key, four.center)
            })
            uniqueFourMap.forEach(center => rainbowSpawns.push(center))

            const uniqueFiveMap = new Map()
            group.fiveInRowMatches.forEach(five => {
                const key = five.coords.map(coord => `${coord.r},${coord.c}`).sort().join('|')
                uniqueFiveMap.set(key, five.center)
            })
            uniqueFiveMap.forEach(center => durianSpawns.push(center))

            group.matches.forEach(m => {
                const neighbors = [
                    {r: m.r - 1, c: m.c}, {r: m.r + 1, c: m.c},
                    {r: m.r, c: m.c - 1}, {r: m.r, c: m.c + 1}
                ]
                neighbors.forEach(n => {
                    if (n.r >= 0 && n.r < rows && n.c >= 0 && n.c < cols) {
                        const neighborCell = board.value[n.r]?.[n.c]
                        if (!neighborCell) return
                        if (isJellyLevel.value && neighborCell.jelly > 0) targetsToDamage.add(`${n.r},${n.c}`)
                        else if (!isJellyLevel.value && neighborCell.obstacle) targetsToDamage.add(`${n.r},${n.c}`)
                        if (neighborCell.chained) cellsToBreakChain.add(`${n.r},${n.c}`)
                    }
                })
            })

            group.matches.forEach(m => {
                const isSpecialTarget =
                    durianSpawns.some(d => d.r === m.r && d.c === m.c) ||
                    rainbowSpawns.some(rCell => rCell.r === m.r && rCell.c === m.c) ||
                    kivanoSpawns.some(kCell => kCell.r === m.r && kCell.c === m.c) ||
                    lemonSpawns.some(lCell => lCell.r === m.r && lCell.c === m.c)

                if (!isSpecialTarget && board.value[m.r][m.c] !== null) {
                    board.value[m.r][m.c] = createCell(null, null)
                }
            })

            durianSpawns.forEach(pos => {
                if (board.value[pos.r][pos.c] !== null) board.value[pos.r][pos.c] = createCell(null, null, false, false, false, true)
            })
            rainbowSpawns.forEach(pos => {
                if (board.value[pos.r][pos.c] !== null) board.value[pos.r][pos.c] = createCell(null, null, true, false, false, false)
            })
            kivanoSpawns.forEach(pos => {
                if (board.value[pos.r][pos.c] !== null) board.value[pos.r][pos.c] = createCell(null, null, false, true, false, false)
            })
            lemonSpawns.forEach(pos => {
                if (board.value[pos.r][pos.c] !== null) board.value[pos.r][pos.c] = createCell(null, null, false, false, true, false)
            })

            targetsToDamage.forEach(str => {
                const [r, c] = str.split(',').map(Number)
                if (board.value[r][c] !== null) {
                    if (isJellyLevel.value) board.value[r][c].jelly = Math.max(0, board.value[r][c].jelly - 1)
                    else board.value[r][c].obstacle = null
                    score.value += 200
                }
            })

            cellsToBreakChain.forEach(str => {
                const [r, c] = str.split(',').map(Number)
                if (board.value[r]?.[c]) board.value[r][c].chained = false
            })

            if (remainingTargets.value === 0) {
                triggerVictory()
                break
            }

            applyGravityAndSpawn()
            await sleep(400)
            group = findMatchGroups(board.value)
        }

        if (remainingTargets.value === 0) {
            triggerVictory()
        } else if (moves.value <= 0 && remainingTargets.value > 0) {
            triggerGameOver()
            return
        }

        await shuffleBoardIfDeadlock()
    } finally {
        isProcessing.value = false
    }
}
