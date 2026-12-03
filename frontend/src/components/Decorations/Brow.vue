<script setup>
import { computed, onUnmounted, ref, watch } from "vue";
import {
  characterPath,
  gameData,
  isBadMood,
  isVibrating,
} from "@/scripts/useGameStore.js";
import { batheStatus, isHovered } from "@/scripts/dragAndDrop.js";
import { APP_VERSION } from "@/scripts/imageVersion.js";
import {isUserLooking} from "@/scripts/actions.js";

const raisedBrow = ref("");
const badMoodBrowRaised = ref(false);

let browNextTimer = null;
let browEndTimer = null;
let badMoodCycleTimer = null;
let badMoodDownTimer = null;

const isInteracting = computed(
    () =>
        Boolean(isVibrating.value) || Boolean(isHovered.value)
);

function clearBadMoodBrowTimers() {
  clearTimeout(badMoodCycleTimer);
  clearTimeout(badMoodDownTimer);
  badMoodCycleTimer = null;
  badMoodDownTimer = null;
}

function resetBrowRaises() {
  clearTimeout(browEndTimer);
  browEndTimer = null;
  raisedBrow.value = "";
  badMoodBrowRaised.value = false;
  clearBadMoodBrowTimers();
}

function scheduleNextBadMoodRaise(delayMs) {
  clearTimeout(badMoodCycleTimer);
  badMoodCycleTimer = setTimeout(() => {
    if (!isBadMood.value || gameData.sleep) {
      badMoodBrowRaised.value = false;
      return;
    }

    badMoodBrowRaised.value = true;
    clearTimeout(badMoodDownTimer);
    badMoodDownTimer = setTimeout(() => {
      badMoodBrowRaised.value = false;
      if (isBadMood.value && !gameData.sleep) {
        // Пауза между следующими подъёмами при плохом настроении (например, 6–12 сек)
        scheduleNextBadMoodRaise(6000 + Math.random() * 6000);
      }
    }, 5000);
  }, delayMs);
}

function triggerRandomBrowRaise() {
  if (!gameData.sleep && !isVibrating.value) {
    // Одна бровь поднимается только при badmood; в остальное время — только обе
    if (isBadMood.value) {
      raisedBrow.value = Math.random() < 0.5 ? "right" : "both";
    } else {
      raisedBrow.value = "both";
    }

    clearTimeout(browEndTimer);
    browEndTimer = setTimeout(() => {
      raisedBrow.value = "";
    }, 5000);
  }

  clearTimeout(browNextTimer);
  const nextDelay = 30000 + Math.random() * 30000;
  browNextTimer = setTimeout(triggerRandomBrowRaise, nextDelay);
}

watch(
    () => gameData.sleep,
    (sleeping) => {
      if (sleeping) {
        resetBrowRaises();
      } else if (isBadMood.value) {
        scheduleNextBadMoodRaise(400);
      }
    }
);

watch(
    isBadMood,
    (bad) => {
      clearBadMoodBrowTimers();
      if (bad && !gameData.sleep) {
        // Первый подъём почти сразу после входа в badmood, затем периодический цикл
        scheduleNextBadMoodRaise(400);
      } else {
        badMoodBrowRaised.value = false;
        if (raisedBrow.value === "right") {
          raisedBrow.value = "";
        }
      }
    },
    { immediate: true }
);

browNextTimer = setTimeout(triggerRandomBrowRaise, 2500);

onUnmounted(() => {
  clearTimeout(browNextTimer);
  resetBrowRaises();
});

const browClasses = computed(() => {
  const classes = [];
  if (gameData.sleep) {
    classes.push("brow-sleep");
    return classes;
  }

  if (isInteracting.value) {
    classes.push("interact-both-up");
  }
  if (raisedBrow.value === "right" && isBadMood.value) {
    classes.push("raise-right");
  }
  if (raisedBrow.value === "both") {
    classes.push("raise-both");
  }
  if (badMoodBrowRaised.value && isBadMood.value) {
    classes.push("badmood-right-up");
  }
  if (isBadMood.value) {
    classes.push("brow-angry");
  }
  return classes;
});
</script>

<template>
  <!-- Брови -->
  <div
      class="absolute inset-0 flex justify-center items-center z-12 pointer-events-none brows-container"
      :class="browClasses"
  >
    <img
        :src="`${characterPath}/eyebrows_left.webp?v=${APP_VERSION}`"
        class="absolute w-45 brow-left select-none"
        alt=""
    />
    <img
        :src="`${characterPath}/eyebrows_right.webp?v=${APP_VERSION}`"
        class="absolute w-45 brow-right select-none"
        alt=""
    />
  </div>
</template>

<style scoped>
.brows-container .brow-left,
.brows-container .brow-right {
  transition: transform 0.22s ease-out;
  will-change: transform;
}

.brows-container.badmood-right-up .brow-right {
  transform: translate3d(0, -1.5px, 0);
}

/* Приподнимается только правая бровь (только при badmood) */
.brows-container.raise-right .brow-right {
  transform: translate3d(0, -1.5px, 0);
}

/* Приподнимаются обе брови */
.brows-container.raise-both .brow-left,
.brows-container.raise-both .brow-right {
  transform: translate3d(0, -1.5px, 0);
}

/* Подъём обеих бровей при нажатии или ведении пальцем */
.brows-container.interact-both-up .brow-left,
.brows-container.interact-both-up .brow-right {
  transform: translate3d(0, -1.5px, 0);
}



</style>
