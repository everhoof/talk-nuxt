<template>
  <svg
    class="icon"
    xmlns="http://www.w3.org/2000/svg"
    :viewBox="viewBox"
    aria-hidden="true"
    focusable="false"
  >
    <slot />
  </svg>
</template>

<script setup lang="ts">
import type {
  IconBaseProps,
  IconBaseSlots,
} from './index';

defineProps<IconBaseProps>();
defineSlots<IconBaseSlots>();
</script>

<style>
</style>
