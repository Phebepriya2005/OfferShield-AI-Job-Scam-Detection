// The inbox page announces changes, so the bell can refresh its number straight away.
export const NOTIFICATIONS_CHANGED_EVENT = "offershield:notifications-changed";

export function announceNotificationsChanged() {
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
}