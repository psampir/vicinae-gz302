import {
  describeResult,
  runZ13Sudo,
  withMutationLock,
  WRITE_TIMEOUT_MS,
} from "./exec";
import type { MutationResult } from "./types";

export type FanPresetName = "auto" | "silent" | "balanced" | "performance" | "aggressive";

export interface FanPresetDefinition {
  name: FanPresetName;
  label: string;
  description: string;
}

export const FAN_PRESETS: FanPresetDefinition[] = [
  {
    name: "auto",
    label: "Auto (firmware)",
    description: "Let the firmware manage both fans",
  },
  {
    name: "silent",
    label: "Silent",
    description: "Lowest noise, reduced sustained performance",
  },
  {
    name: "balanced",
    label: "Balanced",
    description: "Moderate noise and cooling",
  },
  {
    name: "performance",
    label: "Performance",
    description: "Stronger cooling for sustained loads",
  },
  {
    name: "aggressive",
    label: "Aggressive",
    description: "Maximum cooling, highest noise",
  },
];

export const FAN_CURVES: Record<
  Exclude<FanPresetName, "auto">,
  { low: string; high: string }
> = {
  silent: {
    low: "30:0%,45:0%,55:15%,60:25%,65:40%,70:55%,75:75%,80:100%",
    high: "30:80%,45:80%,55:82%,60:85%,65:88%,70:92%,75:96%,80:100%",
  },
  balanced: {
    low: "30:0%,45:10%,55:25%,60:40%,65:55%,70:70%,75:85%,80:100%",
    high: "30:80%,45:80%,55:83%,60:86%,65:90%,70:93%,75:97%,80:100%",
  },
  performance: {
    low: "30:15%,45:25%,55:40%,60:55%,65:70%,70:80%,75:90%,80:100%",
    high: "30:80%,45:82%,55:85%,60:88%,65:92%,70:95%,75:98%,80:100%",
  },
  aggressive: {
    low: "30:30%,45:40%,55:55%,60:65%,65:75%,70:85%,75:95%,80:100%",
    high: "30:82%,45:84%,55:87%,60:90%,65:93%,70:96%,75:98%,80:100%",
  },
};

/** High TDP is anything above the 75 W fan-curve crossover point. */
export function isHighTdp(pl1: number | null): boolean {
  return pl1 !== null && pl1 > 75;
}

/**
 * Labels for silent and balanced curves include a warning at high TDP because
 * their low-temperature section is clamped near 80% to protect the APU.
 */
export function fanPresetLabel(
  preset: FanPresetDefinition,
  pl1: number | null,
): string {
  if (
    isHighTdp(pl1) &&
    (preset.name === "silent" || preset.name === "balanced")
  ) {
    return `${preset.label} (high TDP — limited)`;
  }
  return preset.label;
}

function isFanPresetName(value: string): value is FanPresetName {
  return FAN_PRESETS.some((preset) => preset.name === value);
}

/**
 * Apply a fan preset. `auto` restores the firmware curve; every other preset
 * writes the low or high TDP curve depending on PL1.
 */
export function applyFanPreset(
  name: string,
  pl1: number | null,
): Promise<MutationResult> {
  return withMutationLock(async () => {
    if (!isFanPresetName(name)) {
      return { ok: false, error: `Unknown fan preset: ${name}` };
    }

    if (name === "auto") {
      const result = await runZ13Sudo(["fancurve", "--reset"], WRITE_TIMEOUT_MS);
      return result.code === 0
        ? { ok: true }
        : { ok: false, error: describeResult(result) };
    }

    const curve = FAN_CURVES[name][isHighTdp(pl1) ? "high" : "low"];
    const result = await runZ13Sudo(
      ["fancurve", "--set", curve],
      WRITE_TIMEOUT_MS,
    );
    return result.code === 0
      ? { ok: true }
      : { ok: false, error: describeResult(result) };
  });
}
