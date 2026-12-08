import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { readConfig } from "./config";
import { runZ13 } from "./exec";
import { inferProfile, PROFILES } from "./profiles";
import { readState } from "./state";
import {
  isProfileName,
  type BatteryInfo,
  type FanMode,
  type ProfileName,
  type Snapshot,
} from "./types";

const POWER_SUPPLY_ROOT = "/sys/class/power_supply";

export interface ParsedStatus {
  z13Profile: string;
  pl1: number | null;
  pl2: number | null;
  pl3: number | null;
  tempC: number | null;
  fanRpm: number | null;
  fanMode: FanMode;
}

const EMPTY_STATUS: ParsedStatus = {
  z13Profile: "",
  pl1: null,
  pl2: null,
  pl3: null,
  tempC: null,
  fanRpm: null,
  fanMode: null,
};

function toNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parse `z13ctl status` output. The format is:
 *
 *   APU:     85°C
 *   Fans:    5000 RPM, mode: auto
 *   Profile: performance
 *   TDP:     70W (PL1) / 86W (PL2) / 86W (PL3)
 *   Battery: 100% (limit: 100%)
 */
export function parseStatus(text: string): ParsedStatus {
  if (!text.trim()) return { ...EMPTY_STATUS };

  const profile = /^Profile:\s*(\S+)/im.exec(text);
  const temperature = /APU:\s*(-?\d+(?:\.\d+)?)\s*°C/i.exec(text);
  const fans = /Fans:\s*(\d+)\s*RPM(?:\s*,\s*mode:\s*([A-Za-z]+))?/i.exec(text);
  const tdp = /TDP:\s*(\d+)\s*W\s*\(PL1\)\s*\/\s*(\d+)\s*W\s*\(PL2\)\s*\/\s*(\d+)\s*W\s*\(PL3\)/i.exec(
    text,
  );

  let pl1: number | null = null;
  let pl2: number | null = null;
  let pl3: number | null = null;

  if (tdp) {
    pl1 = toNumber(tdp[1]);
    pl2 = toNumber(tdp[2]);
    pl3 = toNumber(tdp[3]);
  } else {
    const tdpLine = /TDP:[^\n]*/i.exec(text);
    const values = tdpLine ? [...tdpLine[0].matchAll(/(\d+)\s*W/g)] : [];
    if (values.length >= 1) pl1 = toNumber(values[0][1]);
    if (values.length >= 2) pl2 = toNumber(values[1][1]);
    if (values.length >= 3) pl3 = toNumber(values[2][1]);
  }

  const modeValue = fans?.[2]?.toLowerCase();
  const fanMode: FanMode =
    modeValue === "auto" || modeValue === "custom" ? modeValue : null;

  return {
    z13Profile: profile?.[1]?.toLowerCase() ?? "",
    pl1,
    pl2,
    pl3,
    tempC: temperature ? Number.parseFloat(temperature[1]) : null,
    fanRpm: toNumber(fans?.[1]),
    fanMode,
  };
}

/** Parse the numeric charge limit printed by `z13ctl batterylimit --get`. */
export function parseChargeLimit(text: string): number | null {
  const match = /(\d+)\s*%?/.exec(text);
  return match ? toNumber(match[1]) : null;
}

async function readText(path: string): Promise<string> {
  try {
    return (await readFile(path, "utf8")).trim();
  } catch {
    return "";
  }
}

export interface PowerSupplyState extends BatteryInfo {
  acFound: boolean;
}

/**
 * Inspect every entry in /sys/class/power_supply. Mains presence is read from
 * an AC/Mains node with an `online` attribute; percentage and status come from
 * the first real battery (type=Battery with a numeric capacity), skipping
 * HID peripheral batteries.
 */
export async function readPowerSupply(): Promise<PowerSupplyState> {
  let entries: string[];
  try {
    entries = await readdir(POWER_SUPPLY_ROOT);
  } catch {
    return { percent: null, status: "unknown", plugged: null, acFound: false };
  }

  let plugged: boolean | null = null;
  let acFound = false;
  let percent: number | null = null;
  let status = "unknown";
  const batteries: { name: string; percent: number; status: string }[] = [];

  for (const name of [...entries].sort()) {
    const directory = join(POWER_SUPPLY_ROOT, name);
    const type = await readText(join(directory, "type"));

    if (!acFound && (type === "Mains" || type === "AC")) {
      const online = await readText(join(directory, "online"));
      if (online === "0" || online === "1") {
        plugged = online === "1";
        acFound = true;
      }
      continue;
    }

    if (type === "Battery" && !name.startsWith("hid-")) {
      const capacity = await readText(join(directory, "capacity"));
      if (!/^\d+$/.test(capacity)) continue;
      const value = Number.parseInt(capacity, 10);
      if (!Number.isFinite(value)) continue;

      batteries.push({
        name,
        percent: value,
        status:
          (await readText(join(directory, "status"))).toLowerCase() || "unknown",
      });
    }
  }

  // Prefer a system battery (BAT0/BAT1) over peripheral or virtual batteries.
  const battery =
    batteries.find((entry) => /^BAT\d*$/i.test(entry.name)) ?? batteries[0];

  if (battery) {
    percent = battery.percent;
    status = battery.status;
  }

  return { percent, status, plugged, acFound };
}

/**
 * Resolve the concrete profile name from persisted state and hardware. A
 * matching state profile wins; otherwise the closest profile for the current
 * base profile and PL1 is inferred, falling back to the stored value and
 * finally Balanced.
 */
function resolveProfile(
  stateProfile: ProfileName | undefined,
  z13Profile: string,
  pl1: number | null,
): ProfileName {
  if (stateProfile) {
    const definition = PROFILES[stateProfile];
    const matchesBase =
      z13Profile.length === 0 || definition.base === z13Profile;
    const matchesTdp =
      pl1 === null || Math.abs(definition.tdp - pl1) <= 1;

    if (matchesBase && matchesTdp) return stateProfile;

    const inferred = inferProfile(z13Profile || null, pl1);
    return inferred ?? stateProfile;
  }

  return inferProfile(z13Profile || null, pl1) ?? "balanced";
}

/** Collect hardware, charge limit, persisted profile and auto-switch config. */
export async function getSnapshot(): Promise<Snapshot> {
  const [statusResult, limitResult, powerResult] = await Promise.allSettled([
    runZ13(["status"]),
    runZ13(["batterylimit", "--get"]),
    readPowerSupply(),
  ]);

  const statusText =
    statusResult.status === "fulfilled" && statusResult.value.code === 0
      ? statusResult.value.stdout
      : "";
  const limitText =
    limitResult.status === "fulfilled" && limitResult.value.code === 0
      ? limitResult.value.stdout
      : "";
  const power: PowerSupplyState =
    powerResult.status === "fulfilled"
      ? powerResult.value
      : { percent: null, status: "unknown", plugged: null, acFound: false };

  const parsed = parseStatus(statusText);
  const [state, config] = await Promise.all([readState(), readConfig()]);
  const stateProfile = isProfileName(state.profile) ? state.profile : undefined;

  return {
    profile: resolveProfile(stateProfile, parsed.z13Profile, parsed.pl1),
    z13Profile: parsed.z13Profile,
    pl1: parsed.pl1,
    pl2: parsed.pl2,
    pl3: parsed.pl3,
    tempC: parsed.tempC,
    fanRpm: parsed.fanRpm,
    fanMode: parsed.fanMode,
    battery: {
      percent: power.percent,
      status: power.status,
      plugged: power.plugged,
    },
    chargeLimit: parseChargeLimit(limitText),
    auto: config.auto,
  };
}
