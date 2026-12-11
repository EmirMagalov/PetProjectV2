<script setup>
import { onMounted, onUnmounted } from 'vue'
import { APP_VERSION } from '@/scripts/imageVersion.js'
import {gameData} from "../scripts/useGameStore.js";

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  text: {
    type: String,
    default: ''
  },
  textArgs: {
    type: Object,
    default: () => ({})
  },
  alt: {
    type: String,
    default: 'Записка'
  }
})

const emit = defineEmits(['update:modelValue'])

function close() {
  emit('update:modelValue', false)
}

function handleKeydown(e) {
  if (e.key === 'Escape' && props.modelValue) {
    close()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition
        enter-active-class="transition duration-150 ease-out"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition duration-100 ease-in"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
    >
      <div
          v-if="modelValue"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          @click.self="close"
      >
        <div class="relative w-full max-w-md rounded-2xl border border-amber-200/80 bg-amber-50 p-4 text-stone-800 shadow-2xl">
          <!-- Кнопка закрытия -->
          <button
              type="button"
              class="absolute right-3 top-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-amber-200/80 text-stone-700 transition hover:bg-amber-300/90"
              aria-label="Закрыть"
              @click="close"
          >
            ✕
          </button>

          <!-- Лист записки + мелкий текст поверх него -->
          <div class="flex justify-center overflow-hidden rounded-xl bg-amber-100/70 p-2">
            <div class="relative inline-block max-w-full">
              <img
                  :src="`/gamePlay/note.webp?v=${APP_VERSION}`"
                  :alt="alt"
                  class="block max-h-[70vh] w-auto max-w-full rounded-lg object-contain select-none"
              />

              <div
                  class="pointer-events-none absolute inset-0 flex items-center justify-center px-15 py-12 text-center"
              >
                <div
                    class="max-h-full w-full overflow-y-auto whitespace-pre-line break-words font-medium leading-tight text-stone-900/90 drop-shadow-[0_1px_0_rgba(255,250,235,0.65)]"
                >
                  <p class=" text-[12px]">{{ text || $t('note_text', textArgs) }}</p>
                  <p  class="mt-7 text-right text-bold text-[13px]">{{  gameData.name?gameData.name:'' }}</p>
                </div>

              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>