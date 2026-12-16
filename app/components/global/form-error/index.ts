import type { Component } from 'vue';

export interface FormErrorProps {
  errors?: string[];
  icon?: Component;
  widthFull?: boolean;
  margin?: boolean;
}
