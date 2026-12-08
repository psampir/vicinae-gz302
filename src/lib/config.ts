import { mkdir, readFile, rename, writeFile, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { isProfileName, type AppConfig, type AutoConfig } from "./types";

const CONFIG_HOME = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");

/** Directory holding the persisted extension configuration. */
export const CONFIG_DIR = join(CONFIG_HOME, "gz302-command-center");
/** Absolute path of config.json. */
export const CONFIG_PATH = join(CONFIG_DIR, "config.json");

export function defaultConfig(): AppConfig {
  return {
    auto: {
      enabled: false,
      acProfile: "performance",
      batteryProfile: "balanced",
    },
  };
}

let configDirReady: Promise<void> | null = null;

/** Create the config directory so the "Open Config Folder" action always works. */
export function ensureConfigDir(): Promise<void> {
  configDirReady ??= mkdir(CONFIG_DIR, { recursive: true })
    .then(() => undefined)
    .catch(() => undefined);
  return configDirReady;
}

function normalizeAuto(value: unknown): AutoConfig {
  const auto = defaultConfig().auto;
  if (!value || typeof value !== "object") return auto;

  const candidate = value as Record<string, unknown>;
  if (typeof candidate.enabled === "boolean") {
    auto.enabled = candidate.enabled;
  }
  if (isProfileName(candidate.acProfile)) {
    auto.acProfile = candidate.acProfile;
  }
  if (isProfileName(candidate.batteryProfile)) {
    auto.batteryProfile = candidate.batteryProfile;
  }
  return auto;
}

/** Merge a parsed config object with defaults and drop invalid profile names. */
export function normalizeConfig(value: unknown): AppConfig {
  if (!value || typeof value !== "object") return defaultConfig();
  const candidate = value as Record<string, unknown>;
  return { auto: normalizeAuto(candidate.auto) };
}

/** Read config.json, falling back to defaults on missing or invalid files. */
export async function readConfig(): Promise<AppConfig> {
  await ensureConfigDir();
  try {
    const raw = await readFile(CONFIG_PATH, "utf8");
    return normalizeConfig(JSON.parse(raw) as unknown);
  } catch {
    return defaultConfig();
  }
}

/** Persist the configuration atomically. */
export async function writeConfig(config: AppConfig): Promise<void> {
  await writeJsonAtomic(CONFIG_PATH, normalizeConfig(config));
}

/**
 * Write JSON by creating a temporary sibling file and renaming it over the
 * target. A rename on the same filesystem is atomic, so readers never observe
 * a partially written file.
 */
export async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  const directory = dirname(path);
  await mkdir(directory, { recursive: true });

  const temporary = join(
    directory,
    `.${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`,
  );

  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    await rename(temporary, path);
  } catch (error) {
    await unlink(temporary).catch(() => undefined);
    throw error;
  }
}
