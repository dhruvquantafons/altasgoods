import { istHour, istMinuteOfDay, MOCK_EPOCH, seeded } from "../utils";

/** Deliveries completed per hour today at the current hub (8 AM to 9 PM). */
export const hourlyDeliveries = Array.from({ length: 14 }, (_, i) => {
  const hour = 8 + i;
  const r = seeded(hour)();
  const shape = Math.sin(((hour - 8) / 13) * Math.PI);
  // completed hours are full; the running hour (10 AM at 10:30) holds only what is delivered so far
  const full = Math.round(18 + shape * 70 + r * 10);
  const nowHour = istHour(MOCK_EPOCH);
  const done = hour < nowHour ? full : hour === nowHour ? Math.round((full * (istMinuteOfDay(MOCK_EPOCH) % 60)) / 60) : 0;
  return { hour: `${hour > 12 ? hour - 12 : hour} ${hour >= 12 ? "PM" : "AM"}`, delivered: done, planned: Math.round(20 + shape * 75) };
});
