import { accessSync, constants } from "node:fs";
import { delimiter, join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Timeout applied to short read-only z13ctl calls. */
export const READ_TIMEOUT_MS = 5000;
/** Timeout applied to mutating z13ctl calls. */
export const WRITE_TIMEOUT_MS = 30000;

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

let z13ctlPath: string | null | undefined;

/**
 * Resolve `z13ctl` by scanning PATH. The absolute path is cached because the
 * extension is short lived and PATH does not change during a run.
 */
export function resolveZ13ctl(): string | null {
  if (z13ctlPath !== undefined) return z13ctlPath;

  const pathValue = process.env.PATH ?? "";
  for (const dir of pathValue.split(delimiter)) {
    if (!dir) continue;
    const candidate = join(dir, "z13ctl");
    try {
      accessSync(candidate, constants.X_OK);
      z13ctlPath = candidate;
      return candidate;
    } catch {
      // Not executable or missing, keep looking.
    }
  }

  z13ctlPath = null;
  return null;
}

/** Execute a program without a shell. Never throws for non-zero exits. */
export async function runCommand(
  file: string,
  args: string[],
  timeoutMs = READ_TIMEOUT_MS,
): Promise<ExecResult> {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, {
      timeout: timeoutMs,
      maxBuffer: 1024 * 1024,
      encoding: "utf8",
    });
    return { code: 0, stdout: stdout ?? "", stderr: stderr ?? "" };
  } catch (error) {
    const failure = error as NodeJS.ErrnoException & {
      stdout?: string;
      stderr?: string;
    };
    return {
      code: typeof failure.code === "number" ? failure.code : 1,
      stdout: failure.stdout ?? "",
      stderr: failure.stderr ?? failure.message ?? String(error),
    };
  }
}

/** Run z13ctl directly (no elevation). */
export async function runZ13(
  args: string[],
  timeoutMs = READ_TIMEOUT_MS,
): Promise<ExecResult> {
  const bin = resolveZ13ctl();
  if (!bin) {
    return {
      code: 127,
      stdout: "",
      stderr: "z13ctl not found in PATH",
    };
  }
  return runCommand(bin, args, timeoutMs);
}

/** Run z13ctl through non-interactive sudo using its absolute path. */
export async function runZ13Sudo(
  args: string[],
  timeoutMs = WRITE_TIMEOUT_MS,
): Promise<ExecResult> {
  const bin = resolveZ13ctl();
  if (!bin) {
    return {
      code: 127,
      stdout: "",
      stderr: "z13ctl not found in PATH",
    };
  }
  return runCommand("sudo", ["-n", bin, ...args], timeoutMs);
}

/** Human readable error extracted from a failed command. */
export function describeResult(result: ExecResult): string {
  const text = (result.stderr || result.stdout || "").trim();
  if (text) return firstLine(text);
  return `z13ctl exited with code ${result.code}`;
}

/** Normalise an unknown thrown value into a single-line message. */
export function formatError(error: unknown): string {
  if (!error) return "Unknown error";
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : String(error);
  return firstLine(message.replace(/^error:\s*/i, "").trim() || "Unknown error");
}

function firstLine(text: string): string {
  const line = text.split(/\r?\n/).find((part) => part.trim().length > 0) ?? text;
  return line.trim().slice(0, 300);
}

/**
 * Serialise all hardware mutations so concurrent UI actions and the background
 * auto-switch cannot interleave z13ctl writes. Tasks always run even if the
 * previous mutation failed.
 */
let mutationQueue: Promise<unknown> = Promise.resolve();

export function withMutationLock<T>(task: () => Promise<T>): Promise<T> {
  const run = mutationQueue.then(task, task);
  mutationQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}
