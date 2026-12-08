import {
  describeResult,
  runZ13Sudo,
  withMutationLock,
  WRITE_TIMEOUT_MS,
} from "./exec";
import type { MutationResult } from "./types";

/** Supported charge limits. 80% extends battery longevity, 100% full capacity. */
export const CHARGE_LIMITS = [80, 100] as const;

export type ChargeLimit = (typeof CHARGE_LIMITS)[number];

export function isChargeLimit(value: number): value is ChargeLimit {
  return value === 80 || value === 100;
}

/** Set the battery charge limit through z13ctl. */
export function setChargeLimit(limit: number): Promise<MutationResult> {
  return withMutationLock(async () => {
    if (!isChargeLimit(limit)) {
      return { ok: false, error: `Unsupported charge limit: ${limit}%` };
    }

    const result = await runZ13Sudo(
      ["batterylimit", "--set", String(limit)],
      WRITE_TIMEOUT_MS,
    );

    return result.code === 0
      ? { ok: true }
      : { ok: false, error: describeResult(result) };
  });
}
