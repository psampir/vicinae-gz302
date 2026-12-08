import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { writeJsonAtomic } from "./config";
import { isProfileName, type AppState } from "./types";

const STATE_HOME =
  process.env.XDG_STATE_HOME || join(homedir(), ".local", "state");

/** Directory holding the last applied profile and AC transition marker. */
export const STATE_DIR = join(STATE_HOME, "gz302-command-center");
/** Absolute path of state.json. */
export const STATE_PATH = join(STATE_DIR, "state.json");

/**
 * Read state.json. Returns an empty object when the file is missing or
 * malformed, which lets callers infer the active profile from hardware.
 */
export async function readState(): Promise<AppState> {
  try {
    const raw = await readFile(STATE_PATH, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};

    const candidate = parsed as Record<string, unknown>;
    const state: AppState = {};

    if (isProfileName(candidate.profile)) {
      state.profile = candidate.profile;
    }
    if (typeof candidate.lastPlugged === "boolean") {
      state.lastPlugged = candidate.lastPlugged;
    } else if (candidate.lastPlugged === null) {
      state.lastPlugged = null;
    }
    if (typeof candidate.updatedAt === "number" && Number.isFinite(candidate.updatedAt)) {
      state.updatedAt = candidate.updatedAt;
    }
    return state;
  } catch {
    return {};
  }
}

/**
 * Merge a patch into the existing state and persist it atomically. `updatedAt`
 * is always refreshed.
 */
export async function writeState(patch: Partial<AppState>): Promise<void> {
  const current = await readState();
  const next: AppState = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };
  await writeJsonAtomic(STATE_PATH, next);
}
