import { useCallback, useEffect, useState } from "react";
import {
  Action,
  ActionPanel,
  Detail,
  Icon,
  Keyboard,
} from "@vicinae/api";
import { CONFIG_DIR } from "../lib/config";
import { formatError } from "../lib/exec";
import { PROFILES } from "../lib/profiles";
import { getSnapshot } from "../lib/snapshot";
import type { Snapshot } from "../lib/types";

const REFRESH_INTERVAL_MS = 5000;

function powerSource(snapshot: Snapshot): string {
  if (snapshot.battery.plugged === null) return "Unknown";
  return snapshot.battery.plugged ? "AC power" : "Battery";
}

function autoSummary(snapshot: Snapshot): string {
  if (!snapshot.auto.enabled) return "Disabled";
  return `Enabled — AC ${PROFILES[snapshot.auto.acProfile].label}, battery ${
    PROFILES[snapshot.auto.batteryProfile].label
  }`;
}

function toMarkdown(snapshot: Snapshot): string {
  const profile = PROFILES[snapshot.profile];
  const lines = [
    "# GZ302 Status",
    "",
    `- **Profile:** ${profile.label} (${profile.tdp} W)`,
    `- **z13ctl profile:** ${snapshot.z13Profile || "unknown"}`,
    `- **PL1 / PL2 / PL3:** ${formatWatts(snapshot.pl1)} / ${formatWatts(
      snapshot.pl2,
    )} / ${formatWatts(snapshot.pl3)}`,
    `- **APU temperature:** ${
      snapshot.tempC === null ? "unknown" : `${snapshot.tempC} °C`
    }`,
    `- **Fans:** ${
      snapshot.fanRpm === null ? "unknown" : `${snapshot.fanRpm} RPM`
    }${snapshot.fanMode ? ` (${snapshot.fanMode})` : ""}`,
    `- **Battery:** ${
      snapshot.battery.percent === null ? "unknown" : `${snapshot.battery.percent}%`
    } (${snapshot.battery.status})`,
    `- **Power source:** ${powerSource(snapshot)}`,
    `- **Charge limit:** ${
      snapshot.chargeLimit === null ? "unknown" : `${snapshot.chargeLimit}%`
    }`,
    `- **Auto-switch:** ${autoSummary(snapshot)}`,
  ];
  return lines.join("\n");
}

function formatWatts(value: number | null): string {
  return value === null ? "unknown" : `${value} W`;
}

function toPlainText(snapshot: Snapshot): string {
  const profile = PROFILES[snapshot.profile];
  return [
    `Profile: ${profile.label} (${profile.tdp} W)`,
    `z13ctl profile: ${snapshot.z13Profile || "unknown"}`,
    `PL1/PL2/PL3: ${formatWatts(snapshot.pl1)} / ${formatWatts(
      snapshot.pl2,
    )} / ${formatWatts(snapshot.pl3)}`,
    `APU temperature: ${
      snapshot.tempC === null ? "unknown" : `${snapshot.tempC} °C`
    }`,
    `Fans: ${snapshot.fanRpm === null ? "unknown" : `${snapshot.fanRpm} RPM`}${
      snapshot.fanMode ? ` (${snapshot.fanMode})` : ""
    }`,
    `Battery: ${
      snapshot.battery.percent === null ? "unknown" : `${snapshot.battery.percent}%`
    } (${snapshot.battery.status})`,
    `Power source: ${powerSource(snapshot)}`,
    `Charge limit: ${
      snapshot.chargeLimit === null ? "unknown" : `${snapshot.chargeLimit}%`
    }`,
    `Auto-switch: ${autoSummary(snapshot)}`,
  ].join("\n");
}

export function StatusView() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setSnapshot(await getSnapshot());
      setError(null);
    } catch (caught) {
      setError(formatError(caught));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      try {
        const next = await getSnapshot();
        if (!cancelled) {
          setSnapshot(next);
          setError(null);
        }
      } catch (caught) {
        if (!cancelled) setError(formatError(caught));
      }
    };

    void tick();
    const timer = setInterval(() => {
      void tick();
    }, REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (!snapshot) {
    return (
      <Detail
        isLoading
        navigationTitle="GZ302 Status"
        markdown={error ? `# GZ302 Status\n\n${error}` : "# Loading GZ302 status…"}
      />
    );
  }

  const markdown = toMarkdown(snapshot);

  return (
    <Detail
      navigationTitle="GZ302 Status"
      markdown={markdown}
      actions={
        <ActionPanel>
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={() => void reload()}
          />
          <Action.CopyToClipboard
            title="Copy Status"
            content={toPlainText(snapshot)}
            shortcut={Keyboard.Shortcut.Common.Copy}
          />
          <Action.Open
            title="Open Config Folder"
            icon={Icon.Folder}
            target={CONFIG_DIR}
          />
        </ActionPanel>
      }
    />
  );
}
