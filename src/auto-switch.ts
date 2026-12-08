import {
  LaunchType,
  Toast,
  sendDesktopNotification,
  showToast,
  type LaunchProps,
} from "@vicinae/api";
import { runAutoSwitch } from "./lib/auto";
import { readConfig } from "./lib/config";
import { formatError } from "./lib/exec";
import { PROFILES } from "./lib/profiles";

type NoArguments = { arguments: Record<string, never> };

export default async function Command(props: LaunchProps<NoArguments>) {
  try {
    const result = await runAutoSwitch();

    if (result.switched && result.target) {
      await sendDesktopNotification({
        title: "GZ302 profile",
        body: `${result.target.label} (${result.target.tdp} W)`,
      });
      return;
    }

    // Background ticks stay silent; a manual launch explains what happened.
    if (props.launchType === LaunchType.Background) return;

    const config = await readConfig();
    const auto = config.auto.enabled
      ? `Auto-switch is enabled (AC: ${PROFILES[config.auto.acProfile].label}, battery: ${
          PROFILES[config.auto.batteryProfile].label
        }).`
      : "Auto-switch is disabled. Enable it from GZ302 Command Center.";

    let message = auto;
    if (result.reason === "unchanged") {
      message += " The power source has not changed, so no profile was applied.";
    } else if (result.reason === "error" && result.error) {
      message += ` ${formatError(result.error)}`;
    } else if (result.reason === "disabled") {
      message += " No profile was applied.";
    }

    await showToast({
      style:
        result.reason === "error" ? Toast.Style.Failure : Toast.Style.Success,
      title: "GZ302 Auto-Switch",
      message,
    });
  } catch (error) {
    if (props.launchType === LaunchType.Background) return;
    try {
      await showToast({
        style: Toast.Style.Failure,
        title: "GZ302 Auto-Switch",
        message: formatError(error),
      });
    } catch {
      // Ignore notification failures.
    }
  }
}
