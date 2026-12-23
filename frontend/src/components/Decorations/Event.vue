<script setup>
import { ref, onUnmounted } from "vue";
import {addCoin} from "@/scripts/actions.js";
import {scale,location} from "@/scripts/useGameStore.js";

const isClicked = ref(false);
let clickTimer = null;

function handleTreeClick(event) {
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
  addCoin(1,x,y)
  isClicked.value = false;
  requestAnimationFrame(() => {
    isClicked.value = true;
    if (clickTimer) clearTimeout(clickTimer);
    clickTimer = setTimeout(() => {
      isClicked.value = false;
      clickTimer = null;
    }, 240);
  });
}

onUnmounted(() => {
  if (clickTimer) clearTimeout(clickTimer);
});
</script>

<template>
  <div
      v-show="location==='home' || location==='food'"
      class="w-21 absolute   -left-7 z-5 top-17 cursor-pointer pointer-events-none select-none transition-transform duration-200 ease-out"
      :class="isClicked ? 'scale-[1.02]' : 'scale-100'"
  >
    <img class="w-full h-full object-contain pointer-events-none" src="/other/new_year_tree.webp" alt="">
  </div>
</template>