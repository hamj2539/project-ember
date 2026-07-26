export type WeatherId = "clear" | "rain" | "cold-night";

export interface WeatherView {
  id: WeatherId;
  label: string;
  exposureWarning: string | null;
}

export function weatherAt(
  totalMinutes: number,
  sheltered: boolean,
): WeatherView {
  if (!Number.isFinite(totalMinutes) || totalMinutes < 0) {
    throw new Error("Weather time must be a non-negative number");
  }
  const minuteOfDay = Math.floor(totalMinutes) % (24 * 60);
  const id: WeatherId =
    minuteOfDay < 6 * 60 || minuteOfDay >= 20 * 60
      ? "cold-night"
      : minuteOfDay >= 12 * 60 && minuteOfDay < 17 * 60
        ? "rain"
        : "clear";
  const label =
    id === "clear" ? "CLEAR" : id === "rain" ? "RAIN" : "COLD NIGHT";
  return {
    id,
    label,
    exposureWarning:
      id !== "clear" && !sheltered ? "EXPOSURE" : null,
  };
}
