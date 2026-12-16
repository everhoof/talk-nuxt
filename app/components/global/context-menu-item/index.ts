import type { Component } from 'vue';

export interface ContextMenuItemProps {
  important?: boolean;
  icon?: Component;
}

export interface ContextMenuItemEmits {
  click: [event: MouseEvent];
}

export interface ContextMenuItemSlots {
  default?(): unknown;
}
