import {
  describeResult,
  runZ13,
  runZ13Sudo,
  withMutationLock,
  WRITE_TIMEOUT_MS,
  type ExecResult,
} from "./exec";
import type { MutationResult } from "./types";

export type RgbDevice = "keyboard" | "lightbar" | "all";

export interface RgbDeviceDefinition {
  name: RgbDevice;
  label: string;
}

export const RGB_DEVICES: RgbDeviceDefinition[] = [
  { name: "keyboard", label: "Keyboard" },
  { name: "lightbar", label: "Lightbar" },
  { name: "all", label: "All Devices" },
];

export interface RgbColorDefinition {
  label: string;
  hex: string;
}

export const RGB_COLORS: RgbColorDefinition[] = [
  { label: "White", hex: "FFFFFF" },
  { label: "Red", hex: "FF0000" },
  { label: "Green", hex: "00FF00" },
  { label: "Blue", hex: "0000FF" },
  { label: "Purple", hex: "8000FF" },
  { label: "Yellow", hex: "FFFF00" },
  { label: "Orange", hex: "FF8000" },
  { label: "Pink", hex: "FF0080" },
  { label: "Cyan", hex: "00FFFF" },
];

export const RGB_BRIGHTNESS_LEVELS = ["off", "low", "medium", "high"] as const;

export type RgbBrightness = (typeof RGB_BRIGHTNESS_LEVELS)[number];

function deviceArgs(device: RgbDevice): string[] {
  return device === "all" ? [] : ["--device", device];
}

function permissionFailure(result: ExecResult): boolean {
  const text = `${result.stderr} ${result.stdout}`.toLowerCase();
  return (
    text.includes("permission") ||
    text.includes("access denied") ||
    text.includes("not permitted") ||
    text.includes("requires root") ||
    text.includes("eacces") ||
    text.includes("hid")
  );
}

/**
 * Apply one lighting command. Device access is attempted directly first; only
 * permission/HID failures are retried through non-interactive sudo.
 */
function rgbCommand(args: string[]): Promise<MutationResult> {
  return withMutationLock(async () => {
    let result = await runZ13(args, WRITE_TIMEOUT_MS);

    if (result.code !== 0 && permissionFailure(result)) {
      result = await runZ13Sudo(args, WRITE_TIMEOUT_MS);
    }

    if (result.code === 0) return { ok: true };

    const detail = describeResult(result);
    if (permissionFailure(result)) {
      return {
        ok: false,
        error: `${detail} — install the sudoers policy to allow lighting control`,
      };
    }
    return { ok: false, error: detail };
  });
}

function assertDevice(device: RgbDevice): void {
  if (device !== "keyboard" && device !== "lightbar" && device !== "all") {
    throw new Error(`Unknown RGB device: ${String(device)}`);
  }
}

/** Static color at high brightness. */
export async function setStaticColor(
  device: RgbDevice,
  hex: string,
): Promise<MutationResult> {
  assertDevice(device);
  return rgbCommand([
    "apply",
    ...deviceArgs(device),
    "--mode",
    "static",
    "--color",
    hex,
    "--brightness",
    "high",
  ]);
}

/** Change brightness without altering the current effect or color. */
export async function setBrightness(
  device: RgbDevice,
  level: RgbBrightness,
): Promise<MutationResult> {
  assertDevice(device);
  if (!(RGB_BRIGHTNESS_LEVELS as readonly string[]).includes(level)) {
    return { ok: false, error: `Unknown brightness level: ${String(level)}` };
  }
  return rgbCommand(["brightness", level, ...deviceArgs(device)]);
}

export async function setRainbow(device: RgbDevice): Promise<MutationResult> {
  assertDevice(device);
  return rgbCommand([
    "apply",
    ...deviceArgs(device),
    "--mode",
    "rainbow",
    "--speed",
    "normal",
  ]);
}

export async function setColorCycle(device: RgbDevice): Promise<MutationResult> {
  assertDevice(device);
  return rgbCommand([
    "apply",
    ...deviceArgs(device),
    "--mode",
    "cycle",
    "--speed",
    "normal",
  ]);
}

export async function setBreathe(
  device: RgbDevice,
  color: string,
  color2: string,
): Promise<MutationResult> {
  assertDevice(device);
  return rgbCommand([
    "apply",
    ...deviceArgs(device),
    "--mode",
    "breathe",
    "--color",
    color,
    "--color2",
    color2,
  ]);
}

export function allOff(): Promise<MutationResult> {
  return rgbCommand(["off"]);
}

/** White static color on the keyboard and the lightbar. */
export async function allWhite(): Promise<MutationResult> {
  const keyboard = await setStaticColor("keyboard", "FFFFFF");
  if (!keyboard.ok) return keyboard;
  const lightbar = await setStaticColor("lightbar", "FFFFFF");
  if (!lightbar.ok) return lightbar;
  return { ok: true };
}

/** Rainbow animation on the keyboard and the lightbar. */
export async function allRainbow(): Promise<MutationResult> {
  const keyboard = await setRainbow("keyboard");
  if (!keyboard.ok) return keyboard;
  const lightbar = await setRainbow("lightbar");
  if (!lightbar.ok) return lightbar;
  return { ok: true };
}
