import {
  describeResult,
  runZ13,
  runZ13Sudo,
  withMutationLock,
  WRITE_TIMEOUT_MS,
} from "./exec";
import { writeState } from "./state";
import {
  isProfileName,
  PROFILE_NAMES,
  type BaseProfile,
  type MutationResult,
  type ProfileDefinition,
  type ProfileName,
} from "./types";

/** The seven power profiles, ordered from the most conservative to the fastest. */
export const PROFILES: Record<ProfileName, ProfileDefinition> = {
  emergency: {
    name: "emergency",
    label: "Emergency",
    base: "quiet",
    tdp: 10,
    icon: "profile-e.svg",
  },
  battery: {
    name: "battery",
    label: "Battery",
    base: "quiet",
    tdp: 18,
    icon: "profile-b.svg",
  },
  efficient: {
    name: "efficient",
    label: "Efficient",
    base: "quiet",
    tdp: 30,
    icon: "profile-e.svg",
  },
  balanced: {
    name: "balanced",
    label: "Balanced",
    base: "balanced",
    tdp: 40,
    icon: "profile-b.svg",
  },
  performance: {
    name: "performance",
    label: "Performance",
    base: "performance",
    tdp: 55,
    icon: "profile-p.svg",
  },
  gaming: {
    name: "gaming",
    label: "Gaming",
    base: "performance",
    tdp: 70,
    icon: "profile-g.svg",
  },
  maximum: {
    name: "maximum",
    label: "Maximum",
    base: "performance",
    tdp: 90,
    icon: "profile-m.svg",
  },
};

/** All profiles in their canonical display order. */
export const PROFILE_LIST: ProfileDefinition[] = PROFILE_NAMES.map(
  (name) => PROFILES[name],
);

export function isBaseProfile(value: string): value is BaseProfile {
  return value === "quiet" || value === "balanced" || value === "performance";
}

/** Asset path of a profile icon, resolved against the extension assets folder. */
export function profileIconPath(name: ProfileName): string {
  return PROFILES[name].icon;
}

/**
 * Infer the most specific profile from the firmware profile and PL1. A
 * candidate must use the same base profile and be within one watt, so a
 * 70 W performance reading resolves to Gaming rather than Maximum.
 */
export function inferProfile(
  z13Profile: string | null,
  pl1: number | null,
): ProfileName | null {
  const base = (z13Profile ?? "").trim().toLowerCase();
  if (!isBaseProfile(base)) return null;

  if (pl1 !== null) {
    let best: { name: ProfileName; distance: number } | null = null;
    for (const definition of PROFILE_LIST) {
      if (definition.base !== base) continue;
      const distance = Math.abs(definition.tdp - pl1);
      if (distance > 1) continue;
      if (!best || distance < best.distance) {
        best = { name: definition.name, distance };
      }
    }
    return best?.name ?? null;
  }

  // Without a TDP reading, fall back to a sensible representative per base.
  switch (base) {
    case "quiet":
      return "efficient";
    case "balanced":
      return "balanced";
    default:
      return "gaming";
  }
}

/**
 * Prefer running a command as the current user so z13ctl reaches its daemon
 * socket and updates the daemon's persisted state. Fall back to sudo only when
 * the unprivileged path fails (for example missing udev permissions).
 */
async function runUserFirst(args: string[]) {
  const direct = await runZ13(args, WRITE_TIMEOUT_MS);
  if (direct.code === 0) return direct;
  return runZ13Sudo(args, WRITE_TIMEOUT_MS);
}

/**
 * Apply a profile: firmware base profile, explicit TDP, then reset the fan
 * curve to firmware automatic. State is only persisted once the profile and
 * TDP writes succeeded; a failed fan reset is reported as a warning.
 *
 * The base profile and fan reset run without sudo on purpose: going through
 * the z13ctl daemon updates its state, so an old saved custom fan curve is
 * cleared and is not restored on sleep/resume. sudo bypasses the user socket
 * and leaves that saved state untouched.
 */
export function applyProfile(name: string): Promise<MutationResult> {
  return withMutationLock(async () => {
    if (!isProfileName(name)) {
      return { ok: false, error: `Unknown profile: ${name}` };
    }

    const definition = PROFILES[name];

    const base = await runUserFirst(["profile", "--set", definition.base]);
    if (base.code !== 0) {
      return {
        ok: false,
        error: `Could not set ${definition.base} profile: ${describeResult(base)}`,
      };
    }

    const tdpArgs = ["tdp", "--set", String(definition.tdp)];
    if (definition.tdp > 75) tdpArgs.push("--force");

    const tdp = await runZ13Sudo(tdpArgs, WRITE_TIMEOUT_MS);
    if (tdp.code !== 0) {
      return {
        ok: false,
        error: `Could not set ${definition.tdp} W TDP: ${describeResult(tdp)}`,
      };
    }

    const fan = await runUserFirst(["fancurve", "--reset"]);
    const fanWarning =
      fan.code === 0
        ? undefined
        : `Profile applied, but the fan curve reset failed: ${describeResult(fan)}`;

    await writeState({ profile: name });

    return fanWarning ? { ok: true, error: fanWarning } : { ok: true };
  });
}
