import { defineStore } from 'pinia';
import {
  computed,
  reactive,
  toRefs,
} from 'vue';
import { DateTime } from 'luxon';

const snowSeason = {
  startsOn: { month: 12, day: 1 },
  endsBefore: { month: 3, day: 1 },
};

const nightmareNightSeason = {
  startsOn: { month: 10, day: 17 },
  endsBefore: { month: 11, day: 1 },
};

const state = () => ({
  isOBS: false as boolean,
  isPlay: false as boolean,
  theme: 'dark' as string,
  compact: true as boolean,
  snow: true as boolean,
  nightmareNight: true as boolean,
  messageSound: 'none' as string,
  warning: true as boolean,
  timeZone: 'Europe/Moscow' as string,
});
export const useSettingsStore = defineStore('settings', () => {
  const timeZoneCookie = useCookie<string>('settings_timezone', { path: '/', sameSite: 'lax', maxAge: 7_776_000 });
  const themeCookie = useCookie<string>('settings_theme', { path: '/', sameSite: 'lax', maxAge: 7_776_000 });
  const compactCookie = useCookie<boolean>('settings_compact', { path: '/', sameSite: 'lax', maxAge: 7_776_000 });
  const snowCookie = useCookie<boolean>('settings_snow', { path: '/', sameSite: 'lax', maxAge: 315_360_000 });
  const nightmareNightCookie = useCookie<boolean | string>('settings_nightmare_night', { path: '/', sameSite: 'lax', maxAge: 2_592_000 });
  const messageSoundCookie = useCookie<string>('settings_message_sound', { path: '/', sameSite: 'lax', maxAge: 7_776_000 });
  const warningCookie = useCookie<boolean | string>('settings_warning', { path: '/', sameSite: 'lax', maxAge: 21_600 });
  const route = useRoute();
  const storeState = reactive(state());
  const { nightmareNightEnabled, snowEnabled } = useRuntimeConfig().public;
  const isSnowAvailable = useAnnualEventAvailability(snowSeason, snowEnabled);
  const isNightmareNightAvailable = useAnnualEventAvailability(nightmareNightSeason, nightmareNightEnabled);
  const allowsDecorations = computed(() => route.query.style !== 'obs');
  const isSnowEnabled = computed(() => isSnowAvailable.value && storeState.snow && allowsDecorations.value);
  const isNightmareNightEnabled = computed(() =>
    isNightmareNightAvailable.value && storeState.nightmareNight && allowsDecorations.value);

  function initialize() {
    const isOBS = route.query.style === 'obs';
    (storeState.isOBS = isOBS);
    (storeState.isPlay = !!route.query.play);
    if (!isOBS) {
      const timeZone = timeZoneCookie.value;
      if (timeZone) (storeState.timeZone = timeZone);
    }
    const theme = themeCookie.value;
    const compact = compactCookie.value;
    const snow = snowCookie.value;
    const nightmareNight = nightmareNightCookie.value;
    const messageSound = messageSoundCookie.value;
    const warning = warningCookie.value;
    if (theme) setTheme(theme);
    if (compact !== null && compact !== undefined) setCompact(compact);
    if (typeof snow === 'boolean') (storeState.snow = snow);
    if (nightmareNight !== null && nightmareNight !== undefined) {
      (storeState.nightmareNight = nightmareNight === true || nightmareNight === 'true');
    }
    if (messageSound) (storeState.messageSound = messageSound);
    if (warning !== null && warning !== undefined) (storeState.warning = warning === true || warning === 'true');
  }

  function detectTimeZone() {
    if (storeState.isOBS) {
      return;
    }

    const timeZone = DateTime.local().zoneName;
    setTimeZone(timeZone);
  }

  function setTheme(payload: string) {
    themeCookie.value = payload;
    (storeState.theme = payload);
  }

  function setCompact(payload: boolean) {
    compactCookie.value = payload;
    (storeState.compact = payload);
  }

  function setSnow(payload: boolean) {
    snowCookie.value = payload;
    (storeState.snow = payload);
  }

  function setNightmareNight(payload: boolean) {
    nightmareNightCookie.value = payload;
    (storeState.nightmareNight = payload);
  }

  function setMessageSound(payload: string) {
    messageSoundCookie.value = payload;
    (storeState.messageSound = payload);
  }

  function setTimeZone(payload: string) {
    timeZoneCookie.value = payload;
    (storeState.timeZone = payload);
  }

  function setWarning(payload: boolean) {
    warningCookie.value = payload;
    (storeState.warning = payload);
  }
  return {
    ...toRefs(storeState),
    isSnowAvailable,
    isSnowEnabled,
    isNightmareNightAvailable,
    isNightmareNightEnabled,
    initialize,
    detectTimeZone,
    setTheme,
    setCompact,
    setSnow,
    setNightmareNight,
    setMessageSound,
    setTimeZone,
    setWarning,
  };
});
