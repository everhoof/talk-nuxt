import {
  isAnnualEventActiveAt,
  type AnnualEventDates,
} from '~/tools/annual-event';

export function useAnnualEventAvailability(dates: AnnualEventDates, mode: string | boolean = 'auto') {
  // The shared layout clock starts with SSR time and updates in open chat tabs.
  const uiStore = useUiStore();
  return computed(() => isAnnualEventActiveAt(uiStore.now, dates, mode));
}
