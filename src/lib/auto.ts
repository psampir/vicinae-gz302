import { readConfig } from "./config";
import { applyProfile, PROFILES } from "./profiles";
import { readPowerSupply } from "./snapshot";
import { readState, writeState } from "./state";
import { isProfileName, type AutoSwitchResult } from "./types";

/**
 * Reconcile the profile with the current power source. Called every 30 s by
 * the background command and explicitly with `force` when the user enables
 * auto-switch or changes the profile for the active power source.
 */
export async function runAutoSwitch(
  options: { force?: boolean } = {},
): Promise<AutoSwitchResult> {
  const config = await readConfig();
  if (!config.auto.enabled) {
    return { switched: false, reason: "disabled" };
  }

  const power = await readPowerSupply();
  if (power.plugged === null) {
    return {
      switched: false,
      reason: "error",
      error: "Unable to determine whether the device is on AC power",
    };
  }

  const state = await readState();
  if (state.lastPlugged === power.plugged && !options.force) {
    return { switched: false, reason: "unchanged" };
  }

  const targetName = power.plugged
    ? config.auto.acProfile
    : config.auto.batteryProfile;

  if (!isProfileName(targetName)) {
    return {
      switched: false,
      reason: "error",
      error: `Unknown profile in auto-switch config: ${String(targetName)}`,
    };
  }

  const result = await applyProfile(targetName);
  if (!result.ok) {
    return { switched: false, reason: "error", error: result.error };
  }

  await writeState({ lastPlugged: power.plugged });

  return {
    switched: true,
    target: PROFILES[targetName],
    plugged: power.plugged,
  };
}
