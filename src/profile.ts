import {
  LaunchType,
  Toast,
  sendDesktopNotification,
  showToast,
  type LaunchProps,
} from "@vicinae/api";
import { formatError } from "./lib/exec";
import { applyProfile, PROFILES } from "./lib/profiles";
import { isProfileName } from "./lib/types";

type ProfileArguments = {
  arguments: {
    profile: string;
  };
};

async function report(
  launchType: LaunchType,
  success: boolean,
  body: string,
): Promise<void> {
  try {
    if (launchType === LaunchType.CommandLine) {
      await sendDesktopNotification({
        title: success ? "GZ302 profile" : "GZ302 profile failed",
        body,
      });
    } else {
      await showToast({
        style: success ? Toast.Style.Success : Toast.Style.Failure,
        title: success ? "Profile Applied" : "Profile Change Failed",
        message: body,
      });
    }
  } catch {
    // A notification failure must never make the command fail.
  }
}

export default async function Command(props: LaunchProps<ProfileArguments>) {
  const requested = (props.arguments?.profile ?? "").trim().toLowerCase();

  if (!isProfileName(requested)) {
    await report(
      props.launchType,
      false,
      requested
        ? `Unknown profile: ${requested}`
        : "No profile was provided. Choose emergency, battery, efficient, balanced, performance, gaming or maximum.",
    );
    return;
  }

  const definition = PROFILES[requested];

  try {
    const result = await applyProfile(requested);
    if (result.ok) {
      const warning = result.error ? ` — ${result.error}` : "";
      await report(
        props.launchType,
        true,
        `${definition.label} (${definition.tdp} W) applied${warning}`,
      );
    } else {
      await report(
        props.launchType,
        false,
        `Could not apply ${definition.label}: ${formatError(result.error)}`,
      );
    }
  } catch (error) {
    await report(
      props.launchType,
      false,
      `Could not apply ${definition.label}: ${formatError(error)}`,
    );
  }
}
