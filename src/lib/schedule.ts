import type { FocusSettings, ScheduleState } from './types';

const BLOCKED_WEEKDAYS = new Set([1, 2, 3, 4, 5]);

function addDays(date: Date, days: number): Date {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

function isSameCalendarDay(left: Date, right: Date): boolean {
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

function startOfDay(date: Date): Date {
  const nextDate = new Date(date);
  nextDate.setHours(0, 0, 0, 0);
  return nextDate;
}

function withMinutes(baseDate: Date, minutes: number): Date {
  const nextDate = new Date(baseDate);
  nextDate.setHours(0, 0, 0, 0);
  nextDate.setMinutes(minutes);
  return nextDate;
}

export function isValidTimeString(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [hoursText, minutesText] = value.split(':');
  const hours = Number(hoursText);
  const minutes = Number(minutesText);

  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
}

export function timeStringToMinutes(value: string): number {
  const [hoursText, minutesText] = value.split(':');
  return Number(hoursText) * 60 + Number(minutesText);
}

export function hasUsableSchedule(settings: FocusSettings): boolean {
  return (
    isValidTimeString(settings.startTime) &&
    isValidTimeString(settings.endTime) &&
    settings.startTime !== settings.endTime
  );
}

function isBlockingActive(startMinutes: number, endMinutes: number, now: Date): boolean {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const today = now.getDay();

  if (startMinutes < endMinutes) {
    return BLOCKED_WEEKDAYS.has(today) && currentMinutes >= startMinutes && currentMinutes < endMinutes;
  }

  const previousDay = (today + 6) % 7;

  return (
    (BLOCKED_WEEKDAYS.has(today) && currentMinutes >= startMinutes) ||
    (BLOCKED_WEEKDAYS.has(previousDay) && currentMinutes < endMinutes)
  );
}

function getNextTransition(startMinutes: number, endMinutes: number, now: Date): Date | null {
  const anchor = startOfDay(now);
  const transitions: Date[] = [];

  for (let dayOffset = 0; dayOffset <= 8; dayOffset += 1) {
    const day = addDays(anchor, dayOffset);

    if (!BLOCKED_WEEKDAYS.has(day.getDay())) {
      continue;
    }

    transitions.push(withMinutes(day, startMinutes));

    if (startMinutes < endMinutes) {
      transitions.push(withMinutes(day, endMinutes));
    } else {
      transitions.push(withMinutes(addDays(day, 1), endMinutes));
    }
  }

  transitions.sort((left, right) => left.getTime() - right.getTime());

  return transitions.find((transition) => transition.getTime() > now.getTime()) ?? null;
}

export function getScheduleState(settings: FocusSettings, now: Date = new Date()): ScheduleState {
  if (!hasUsableSchedule(settings)) {
    return {
      active: false,
      nextTransition: null
    };
  }

  const startMinutes = timeStringToMinutes(settings.startTime);
  const endMinutes = timeStringToMinutes(settings.endTime);

  return {
    active: isBlockingActive(startMinutes, endMinutes, now),
    nextTransition: getNextTransition(startMinutes, endMinutes, now)
  };
}

export function formatClockTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  }).format(date);
}

export function formatTransitionLabel(target: Date, now: Date = new Date()): string {
  if (isSameCalendarDay(target, now)) {
    return `today at ${formatClockTime(target)}`;
  }

  const tomorrow = addDays(startOfDay(now), 1);

  if (isSameCalendarDay(target, tomorrow)) {
    return `tomorrow at ${formatClockTime(target)}`;
  }

  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(target);
  return `${weekday} at ${formatClockTime(target)}`;
}
