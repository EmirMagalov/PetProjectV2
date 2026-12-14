import interact from 'interactjs';
import {computed, ref} from "vue";
import {
    currentSerumIndex,
    laboratoryIngredientsList,
    serumCartList
} from "@/scripts/basket.js";
import {serumRecipes} from "@/scripts/laboratoryScripts/recipes.js";
import {currentDraggedItem, gameData} from "@/scripts/useGameStore.js";
import {ingredientList} from "@/scripts/laboratoryScripts/ingredientItems.js";
import {incrementTaskProgress} from "@/scripts/dealyTasks.js";
import {useDraggable} from "@vueuse/core";
import {resetEyeLook, updateEyeLook} from "@/scripts/actions.js";
import {foodConsumedByPipe, foodEl, handleEnd, handleMove} from "@/scripts/dragAndDrop.js";

export const ingredientDropZoneRef = ref(null);
export const activeIngredient = ref([]); // Что лежит на столе сейчас
export const craftedSerumModal = ref(null); // Данные для всплывающего окна
export const lastCrafted = ref(null);
export const lastCraftedQuantity = ref(1);
export const serumEl = ref(null);
export const isDraggingLaboratory = ref(false);
export const activeDraggingIngredientId = ref(null)
let actionTimer = null
let currentHoveredItem = null;
let craftTimer = null;

function clearActionTimer() {
    if (actionTimer) {
        clearTimeout(actionTimer)
        actionTimer = null
    }
}

export function initIngredientInteract(el, itemData, isDraggingRef) {
    if (!el) return
    if (el.dataset.interactInitialized) return
    el.dataset.interactInitialized = 'true'

    interact(el).draggable({
        inertia: false,
        listeners: {
            start(event) {
                clearActionTimer()
                currentDraggedItem.value = 'ingredient'
                activeDraggingIngredientId.value = itemData.id
                // foodConsumedByPipe.value = false
                // event.target.style.zIndex = '150'
            },
            move(event) {
                const target = event.target
                const x = (parseFloat(target.getAttribute('data-x')) || 0) + event.dx
                const y = (parseFloat(target.getAttribute('data-y')) || 0) + event.dy

                target.style.transform = `translate(${x}px, ${y}px)`
                target.setAttribute('data-x', x)
                target.setAttribute('data-y', y)

                const fakeEvent = {
                    clientX: event.clientX,
                    clientY: event.clientY,
                    touches: [{clientX: event.clientX, clientY: event.clientY}]
                }
                updateEyeLook(fakeEvent)
                ingredientMove(fakeEvent, itemData)
            },
            end(event) {
                const target = event.target
                // target.style.zIndex = '150'

                if (isDraggingRef) isDraggingRef.value = false // Выключаем призрак
                ingredientEnd(itemData)
                resetEyeLook(600)
                activeDraggingIngredientId.value = null
                target.style.transition = 'none'
                target.style.transform = 'translate(0px, 0px)'
                target.setAttribute('data-x', 0)
                target.setAttribute('data-y', 0)
            }
        }
    })
}


export function initSerumInteract(el) {
    if (!el) return
    if (el.dataset.interactInitialized) return
    el.dataset.interactInitialized = 'true'

    interact(el).draggable({
        inertia: false, // Мгновенный отклик без инерции
        listeners: {
            start(event) {
                clearActionTimer()
                isDraggingLaboratory.value = true
                currentDraggedItem.value = 'serum'
                foodConsumedByPipe.value = false
                // event.target.style.zIndex = '150'
            },
            move(event) {
                const target = event.target
                const x = (parseFloat(target.getAttribute('data-x')) || 0) + event.dx
                const y = (parseFloat(target.getAttribute('data-y')) || 0) + event.dy

                target.style.transform = `translate(${x}px, ${y}px)`
                target.setAttribute('data-x', x)
                target.setAttribute('data-y', y)

                const fakeEvent = {
                    clientX: event.clientX,
                    clientY: event.clientY,
                    touches: [{clientX: event.clientX, clientY: event.clientY}]
                }
                updateEyeLook(fakeEvent)
                const serumItem = serumCartList.value?.[currentSerumIndex.value]
                handleMove(fakeEvent, 'food', serumItem)
            },
            end(event) {
                const target = event.target
                isDraggingLaboratory.value = false
                const serumItem = serumCartList.value?.[currentSerumIndex.value]
                handleEnd('food', serumItem)
                resetEyeLook(600)

                // Мгновенный возврат на исходную позицию
                target.style.transition = 'none'
                target.style.transform = 'translate(0px, 0px)'
                target.setAttribute('data-x', 0)
                target.setAttribute('data-y', 0)
            }
        }
    })
}

export const getPurchasedItem = (ingredientId) => {
    return laboratoryIngredientsList.value.find(item => item.id === ingredientId);
};

// 🌟 Фабрика для создания независимого draggable под каждый конкретный предмет
export function useItemDraggable(elementRef, itemData) {
    const canDragMore = () => {
        const purchased = laboratoryIngredientsList.value.find(i => i.id === itemData.id);
        const ownedCount = purchased ? purchased.count : 0;
        const onTable = activeIngredient.value.find(i => i.id === itemData.id);
        const tableCount = onTable ? onTable.count : 0;
        return tableCount < ownedCount;
    };

    const drag = useDraggable(elementRef, {
        onStart: () => {
            if (!canDragMore()) return false;
            const rect = elementRef.value?.getBoundingClientRect();
            if (rect) {
                drag.x.value = rect.left;
                drag.y.value = rect.top;
            }
        },
        onMove: (pos, event) => {
            if (!canDragMore()) return;
            ingredientMove(event, itemData);
        },
        onEnd: () => {
            if (!canDragMore()) return;
            ingredientEnd(itemData);
        }
    });

    return {
        ...drag,
        canDragMore
    };
}

export function ingredientMove(event, item) {

    if (!ingredientDropZoneRef.value || typeof ingredientDropZoneRef.value.getBoundingClientRect !== 'function') return;

    const dropRect = ingredientDropZoneRef.value.getBoundingClientRect();
    const clientX = event.clientX;
    const clientY = event.clientY;

    const isInside = (
        clientX >= dropRect.left &&
        clientX <= dropRect.right &&
        clientY >= dropRect.top &&
        clientY <= dropRect.bottom
    );

    currentHoveredItem = isInside ? item : null;
}

export function ingredientEnd(item) {
    isDraggingLaboratory.value = false
    if (currentHoveredItem && currentHoveredItem.id === item.id) {
        const purchasedItem = laboratoryIngredientsList.value.find(i => i.id === item.id);
        const ownedCount = purchasedItem ? purchasedItem.count : 0;

        const existingOnTable = activeIngredient.value.find(i => i.id === item.id);
        const currentOnTableCount = existingOnTable ? existingOnTable.count : 0;

        if (currentOnTableCount < ownedCount) {
            if (existingOnTable) {
                existingOnTable.count++;
            } else {
                activeIngredient.value.push({
                    ...item,
                    count: 1
                });
            }
        }
    }
    currentHoveredItem = null;
}


// 📊 Вычисляем прогресс для подсказок
export const recipesProgress = computed(() => {
    return serumRecipes.map(recipe => {
        let hasAnyMatch = false;
        let hasAll = true;
        let totalRequired = 0;
        let totalCurrent = 0;

        const requirementsList = [];

        for (const [reqId, reqCount] of Object.entries(recipe.requirements)) {
            totalRequired += reqCount;
            const tableItem = activeIngredient.value.find(i => i.id === reqId);
            const currentCount = tableItem ? tableItem.count : 0;
            totalCurrent += Math.min(currentCount, reqCount);

            if (currentCount > 0) {
                hasAnyMatch = true;
            }

            const ingredientInfo = ingredientList.find(i => i.id === reqId);
            const isEnough = currentCount >= reqCount;

            if (!isEnough) {
                hasAll = false;
            }

            requirementsList.push({
                id: reqId,
                name: ingredientInfo?.name || reqId,
                image: ingredientInfo?.image || '',
                current: currentCount,
                required: reqCount,
                needed: Math.max(0, reqCount - currentCount),
                isEnough: isEnough
            });
        }

        return {
            ...recipe,
            hasAnyMatch,
            isReady: hasAll,
            requirementsList,
            progressPercent: Math.round((totalCurrent / totalRequired) * 100)
        };
    }).filter(recipe => recipe.hasAnyMatch);
});

// 🧪 Функция крафта (принимает переданный рецепт из кнопки)
export function craftSerum(targetRecipe) {
    const recipe = targetRecipe;
    if (!recipe || !recipe.isReady) return;

    // 1. Списываем ингредиенты из общей корзины (gameData.cart)
    const updatedCart = {...gameData.cart};
    for (const [reqId, reqCount] of Object.entries(recipe.requirements)) {
        if (updatedCart[reqId]) {
            updatedCart[reqId] -= reqCount;
            if (updatedCart[reqId] <= 0) {
                delete updatedCart[reqId];
            }
        }
    }
    gameData.cart = updatedCart;
    incrementTaskProgress('serum', 1)
    // 2. Списываем ингредиенты СО СТОЛА
    for (const [reqId, reqCount] of Object.entries(recipe.requirements)) {
        const tableIndex = activeIngredient.value.findIndex(i => i.id === reqId);
        if (tableIndex !== -1) {
            const tableItem = activeIngredient.value[tableIndex];
            if (tableItem.count > reqCount) {
                tableItem.count -= reqCount;
            } else {
                activeIngredient.value.splice(tableIndex, 1);
            }
        }
    }

    // 3. Сохраняем готовую сыворотку в инвентарь
    const newCount = (gameData.cart[recipe.id] || 0) + 1;
    gameData.cart = {
        ...gameData.cart,
        [recipe.id]: newCount
    };

    // 4. Показываем модальное окно успешного крафта
    craftedSerumModal.value = recipe;

    // 5. Передаем точное количество из корзины в тост
    lastCrafted.value = recipe;
    lastCraftedQuantity.value = newCount;

    if (craftTimer) clearTimeout(craftTimer);
    craftTimer = setTimeout(() => {
        lastCrafted.value = null;
    }, 3000);
}

export function closeCraftModal() {
    craftedSerumModal.value = null;
}


export function getAvailableIngredientCount(ingredientId) {
    const purchasedItem = laboratoryIngredientsList.value.find(i => i.id === ingredientId);
    const purchasedCount = purchasedItem ? purchasedItem.count : 0;

    // Сколько штук этого же ингредиента сейчас лежит на столе
    const tableItem = activeIngredient.value.find(i => i.id === ingredientId);
    const onTableCount = tableItem ? tableItem.count : 0;

    // Возвращаем то, что осталось доступным для переноса
    return Math.max(0, purchasedCount - onTableCount);
}


// Во вспомогательной функции в dragAndDrop_2.js:
export function getTotalIngredientCount(ingredientId) {
    // Лимит 10 штук должен считаться по общему купленному количеству в корзине!
    return gameData.cart && gameData.cart[ingredientId] ? Number(gameData.cart[ingredientId]) : 0;
}