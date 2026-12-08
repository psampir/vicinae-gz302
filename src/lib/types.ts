export const PROFILE_NAMES = [
  "emergency",
  "battery",
  "efficient",
  "balanced",
  "performance",
  "gaming",
  "maximum",
] as const;

export type ProfileName = (typeof PROFILE_NAMES)[number];

export function isProfileName(value: unknown): value is ProfileName {
  return typeof value === "string" && (PROFILE_NAMES as readonly string[]).includes(value);
}

export type BaseProfile = "quiet" | "balanced" | "performance";

export interface ProfileDefinition {
  /** Stable identifier used in config, state and CLI arguments. */
  name: ProfileName;
  /** Human readable name. */
  label: string;
  /** Underlying z13ctl performance profile. */
  base: BaseProfile;
  /** Sustained package power limit in watts (PL1). */
  tdp: number;
  /** Bundled icon file name inside `assets/`. */
  icon: string;
}

export interface AutoConfig {
  enabled: boolean;
  acProfile: ProfileName;
  batteryProfile: ProfileName;
}

export interface AppConfig {
  auto: AutoConfig;
}

export interface AppState {
  profile?: ProfileName;
  /** Last known AC state, used to detect transitions between runs. */
  lastPlugged?: boolean | null;
  updatedAt?: number;
}

export interface BatteryInfo {
  percent: number | null;
  status: string;
  plugged: boolean | null;
}

export type FanMode = "auto" | "custom" | null;

export interface Snapshot {
  profile: ProfileName;
  z13Profile: string;
  pl1: number | null;
  pl2: number | null;
  pl3: number | null;
  tempC: number | null;
  fanRpm: number | null;
  fanMode: FanMode;
  battery: BatteryInfo;
  chargeLimit: number | null;
  auto: AutoConfig;
}

export interface MutationResult {
  ok: boolean;
  /** Failure reason, or a non-fatal warning when `ok` is true. */
  error?: string;
}

export type AutoSwitchReason = "disabled" | "unchanged" | "error";

export interface AutoSwitchResult {
  switched: boolean;
  reason?: AutoSwitchReason;
  target?: ProfileDefinition;
  plugged?: boolean;
  error?: string;
}
