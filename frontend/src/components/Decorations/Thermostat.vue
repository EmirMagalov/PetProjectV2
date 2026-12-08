<script setup>

import {currentTemp} from "@/scripts/weather.js";
import {gameData, isForecastOpen} from "@/scripts/useGameStore.js";
import {location} from "@/scripts/useGameStore.js";
</script>

<template>
  <div
      v-show="currentTemp"
      v-if="location === 'home' || location === 'food'"
      @click.stop="isForecastOpen = true"
      class="absolute right-8 top-28 z-15 pointer-events-auto cursor-pointer scale-60 origin-right transition-all duration-500"
      :class="{ 'drop-shadow-[0_0_8px_rgba(74,222,128,0.95)] brightness-125': gameData.sleep }"
  >
    <div
        class="w-15 h-10  rounded-[3px] border-4 border-b-8 border-white p-[1.5px] shadow-[0_1px_3px_rgba(0,0,0,0.45),0_0_8px_rgba(74,222,128,0.55)] flex flex-col items-center justify-center leading-none select-none overflow-hidden"
    >
      <div
          class="w-full h-full rounded-[2px] bg-emerald-400 border border-emerald-500/60 font-bold shadow-[inset_0_0_8px_rgba(255,255,255,0.65),0_0_14px_rgba(74,222,128,0.9)] flex items-center justify-center text-[13px] font-mono text-neutral-950 overflow-hidden whitespace-nowrap"
      >
        {{
          currentTemp
        }}
      </div>
      <div
          class="absolute -bottom-1 left-1/2 -translate-1/2 w-2 h-2 rounded-full  animate-pulse   flex items-center justify-center leading-none pointer-events-none"
          aria-hidden="true"
      >
        <img src="/gamePlay/power_button_icon.webp" alt="">
      </div>
    </div>
  </div>
  <div
      v-show="currentTemp"
      v-if="location==='bedroom'"
      @click.stop="isForecastOpen = true"
      class="absolute right-27 top-16 z-15 pointer-events-auto cursor-pointer scale-60 origin-right transition-all duration-500"

  >
    <div
        class="relative w-15 h-10 rounded-[3px] border-4 border-b-8 p-[1.5px] shadow-[0_1px_3px_rgba(0,0,0,0.45)] flex flex-col items-center justify-center leading-none select-none overflow-hidden transition-all duration-500"
        :class="gameData.sleep ? 'border-neutral-300/60' : 'border-white'"
    >
      <div
          class="w-full h-full rounded-[2px] bg-emerald-400 border border-emerald-500/60 font-bold shadow-[inset_0_0_8px_rgba(255,255,255,0.65),0_0_14px_rgba(74,222,128,0.9)] flex items-center justify-center text-[13px] font-mono text-neutral-950 overflow-hidden whitespace-nowrap"
          :class="gameData.sleep
          ? 'brightness-125 shadow-[inset_0_0_10px_rgba(255,255,255,0.8),0_0_16px_rgba(74,222,128,1)] drop-shadow-[0_0_8px_rgba(74,222,128,0.95)]'
          : 'shadow-[inset_0_0_8px_rgba(255,255,255,0.65),0_0_14px_rgba(74,222,128,0.9)]'"
      >
        {{
          currentTemp
        }}
      </div>

    </div>
    <div
        class="absolute -bottom-1 left-1/2 -translate-1/2 w-2 h-2 rounded-full  animate-pulse   flex items-center justify-center leading-none pointer-events-none"
        :class="gameData.sleep
          ? 'brightness-125 shadow-[inset_0_0_10px_rgba(255,255,255,0.8),0_0_16px_rgba(74,222,128,1)] drop-shadow-[0_0_8px_rgba(74,222,128,0.95)]'
          : 'shadow-[inset_0_0_8px_rgba(255,255,255,0.65),0_0_14px_rgba(74,222,128,0.9)]'"
        aria-hidden="true"
    >
      <img src="/gamePlay/power_button_icon.webp" alt="">
    </div>
  </div>
</template>

<style scoped>

</style>