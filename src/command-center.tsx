import { useCallback, useEffect, useState } from "react";
import {
  Action,
  ActionPanel,
  Color,
  Icon,
  List,
  Toast,
  showToast,
} from "@vicinae/api";
import { AboutView } from "./components/about-view";
import { ProfilePicker } from "./components/profile-picker";
import { RgbView } from "./components/rgb-view";
import { StatusView } from "./components/status-view";
import { runAutoSwitch } from "./lib/auto";
import { setChargeLimit } from "./lib/battery";
import { CONFIG_DIR, readConfig, writeConfig } from "./lib/config";
import { formatError } from "./lib/exec";
import {
  applyFanPreset,
  FAN_PRESETS,
  fanPresetLabel,
  isHighTdp,
} from "./lib/fan";
import { applyProfile, profileIconPath, PROFILE_LIST, PROFILES } from "./lib/profiles";
import { allOff, allRainbow, allWhite } from "./lib/rgb";
import { getSnapshot } from "./lib/snapshot";
import type { MutationResult, Snapshot } from "./lib/types";

const REFRESH_INTERVAL_MS = 5000;

export default function Command() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  const reload = useCallback(async () => {
    try {
      setSnapshot(await getSnapshot());
    } catch {
      // Keep the previous snapshot if a read fails; the list must stay usable.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      try {
        const next = await getSnapshot();
        if (!cancelled) setSnapshot(next);
      } catch {
        // Ignore transient read failures and retry on the next tick.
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

  const runMutation = useCallback(
    async (options: {
      title: string;
      success: string;
      action: () => Promise<MutationResult>;
    }) => {
      const toast = await showToast({
        style: Toast.Style.Animated,
        title: options.title,
      });

      try {
        const result = await options.action();
        if (result.ok) {
          toast.style = Toast.Style.Success;
          toast.title = options.success;
          if (result.error) toast.message = result.error;
        } else {
          toast.style = Toast.Style.Failure;
          toast.title = "Action failed";
          toast.message = formatError(result.error);
        }
      } catch (error) {
        toast.style = Toast.Style.Failure;
        toast.title = "Action failed";
        toast.message = formatError(error);
      }

      await reload();
    },
    [reload],
  );

  const toggleAuto = useCallback(
    async (next: boolean) => {
      const toast = await showToast({
        style: Toast.Style.Animated,
        title: next ? "Enabling auto-switch…" : "Disabling auto-switch…",
      });

      try {
        const config = await readConfig();
        await writeConfig({ auto: { ...config.auto, enabled: next } });

        if (next) {
          const result = await runAutoSwitch({ force: true });
          if (result.switched && result.target) {
            toast.style = Toast.Style.Success;
            toast.title = "Auto-switch enabled";
            toast.message = `Applied ${result.target.label} (${result.target.tdp} W)`;
          } else if (result.reason === "error") {
            toast.style = Toast.Style.Failure;
            toast.title = "Auto-switch enabled, but the profile was not applied";
            toast.message = formatError(result.error);
          } else {
            toast.style = Toast.Style.Success;
            toast.title = "Auto-switch enabled";
            toast.message = "Waiting for the next power source change";
          }
        } else {
          toast.style = Toast.Style.Success;
          toast.title = "Auto-switch disabled";
          toast.message = "Profiles will no longer change automatically";
        }
      } catch (error) {
        toast.style = Toast.Style.Failure;
        toast.title = "Could not update auto-switch";
        toast.message = formatError(error);
      }

      await reload();
    },
    [reload],
  );

  if (!snapshot) {
    return (
      <List isLoading navigationTitle="GZ302 Command Center">
        <List.EmptyView
          title="Loading GZ302 status"
          description="Reading z13ctl and system state"
          icon={Icon.Gauge}
        />
      </List>
    );
  }

  const current = PROFILES[snapshot.profile];
  const pluggedLabel =
    snapshot.battery.plugged === null
      ? "Power source unknown"
      : snapshot.battery.plugged
        ? "AC power"
        : "On battery";
  const batteryLabel =
    snapshot.battery.percent === null
      ? "Battery unknown"
      : `Battery ${snapshot.battery.percent}%`;
  const fanLabel =
    snapshot.fanRpm === null ? "Fan unknown" : `Fan ${snapshot.fanRpm} RPM`;
  const temperatureLabel =
    snapshot.tempC === null ? "temperature unknown" : `${snapshot.tempC}°C`;
  const pl1Label = snapshot.pl1 === null ? "TDP unknown" : `${snapshot.pl1} W`;

  return (
    <List
      navigationTitle="GZ302 Command Center"
      searchBarPlaceholder="Search profiles, fans, RGB, battery…"
    >
      <List.Section title="Status">
        <List.Item
          title={`${current.label} (${current.tdp} W)`}
          subtitle={`${pluggedLabel} · ${batteryLabel} · ${fanLabel} · ${temperatureLabel}`}
          icon={profileIconPath(snapshot.profile)}
          accessories={[
            { tag: { value: pluggedLabel, color: snapshot.battery.plugged ? Color.Green : Color.Orange } },
            { text: pl1Label },
          ]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Show Full Status"
                icon={Icon.Gauge}
                target={<StatusView />}
              />
            </ActionPanel>
          }
        />
      </List.Section>

      <List.Section title="Power Profiles">
        {PROFILE_LIST.map((definition) => {
          const active = definition.name === snapshot.profile;
          return (
            <List.Item
              key={definition.name}
              title={definition.label}
              subtitle={`${definition.tdp} W`}
              icon={profileIconPath(definition.name)}
              keywords={[
                definition.name,
                `${definition.tdp}w`,
                `${definition.tdp} w`,
                "tdp",
                "power",
                definition.base,
              ]}
              active={active}
              accessories={[
                { tag: { value: `${definition.tdp} W` } },
                ...(active
                  ? [{ tag: { value: "active", color: Color.Green } }]
                  : []),
              ]}
              actions={
                <ActionPanel>
                  <Action
                    title={`Apply ${definition.label}`}
                    icon={Icon.Bolt}
                    onAction={() =>
                      void runMutation({
                        title: `Applying ${definition.label} (${definition.tdp} W)…`,
                        success: `${definition.label} applied (${definition.tdp} W)`,
                        action: () => applyProfile(definition.name),
                      })
                    }
                  />
                  <Action.CopyToClipboard
                    title="Copy Profile Name"
                    content={definition.name}
                  />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>

      <List.Section title="Battery Health">
        {[100, 80].map((limit) => (
          <List.Item
            key={limit}
            title={`Charge Limit ${limit}%`}
            subtitle={
              limit === 100
                ? "Full capacity for long sessions away from a charger"
                : "Extends battery lifespan for mostly plugged-in use"
            }
            icon={limit === 100 ? Icon.BatteryCharging : Icon.Battery}
            keywords={["battery", "charge", "limit", `${limit}%`]}
            accessories={
              snapshot.chargeLimit === limit
                ? [
                    {
                      tag: {
                        value: "current",
                        color: Color.Green,
                      },
                    },
                  ]
                : []
            }
            actions={
              <ActionPanel>
                <Action
                  title={`Set Charge Limit to ${limit}%`}
                  icon={Icon.BatteryCharging}
                  onAction={() =>
                    void runMutation({
                      title: `Setting charge limit to ${limit}%…`,
                      success: `Charge limit set to ${limit}%`,
                      action: () => setChargeLimit(limit),
                    })
                  }
                />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      <List.Section
        title="Fan Curves"
        subtitle={isHighTdp(snapshot.pl1) ? "High TDP curves active" : undefined}
      >
        {FAN_PRESETS.map((preset) => (
          <List.Item
            key={preset.name}
            title={fanPresetLabel(preset, snapshot.pl1)}
            subtitle={preset.description}
            icon={preset.name === "auto" ? Icon.Wind : Icon.Gauge}
            keywords={["fan", "curve", "cooling", preset.name]}
            accessories={
              preset.name === "auto"
                ? [{ text: snapshot.fanMode ?? "unknown" }]
                : []
            }
            actions={
              <ActionPanel>
                <Action
                  title={`Apply ${preset.label}`}
                  icon={Icon.Wind}
                  onAction={() =>
                    void runMutation({
                      title: `Applying ${preset.label} fan curve…`,
                      success: `${preset.label} fan curve applied`,
                      action: () => applyFanPreset(preset.name, snapshot.pl1),
                    })
                  }
                />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      <List.Section title="RGB">
        <List.Item
          title="All Off"
          subtitle="Turn off keyboard and lightbar lighting"
          icon={Icon.LightBulbOff}
          keywords={["rgb", "lighting", "off", "dark"]}
          actions={
            <ActionPanel>
              <Action
                title="Turn All Lighting Off"
                icon={Icon.LightBulbOff}
                onAction={() =>
                  void runMutation({
                    title: "Turning lighting off…",
                    success: "All lighting off",
                    action: allOff,
                  })
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="All White"
          subtitle="Static white on keyboard and lightbar"
          icon={Icon.LightBulb}
          keywords={["rgb", "lighting", "white"]}
          actions={
            <ActionPanel>
              <Action
                title="Set All Lighting to White"
                icon={Icon.LightBulb}
                onAction={() =>
                  void runMutation({
                    title: "Setting lighting to white…",
                    success: "All lighting set to white",
                    action: allWhite,
                  })
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="All Rainbow"
          subtitle="Rainbow animation on keyboard and lightbar"
          icon={Icon.Stars}
          keywords={["rgb", "lighting", "rainbow", "animation"]}
          actions={
            <ActionPanel>
              <Action
                title="Start Rainbow Animation"
                icon={Icon.Stars}
                onAction={() =>
                  void runMutation({
                    title: "Starting rainbow animation…",
                    success: "Rainbow animation started",
                    action: allRainbow,
                  })
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="RGB Controls…"
          subtitle="Colors, brightness and animations per device"
          icon={Icon.Keyboard}
          keywords={["rgb", "keyboard", "lightbar", "color", "brightness"]}
          actions={
            <ActionPanel>
              <Action.Push title="Open RGB Controls" icon={Icon.Keyboard} target={<RgbView />} />
            </ActionPanel>
          }
        />
      </List.Section>

      <List.Section title="Auto-Switch">
        <List.Item
          title={`Auto-Switch: ${snapshot.auto.enabled ? "Enabled" : "Disabled"}`}
          subtitle={`AC: ${PROFILES[snapshot.auto.acProfile].label} · Battery: ${
            PROFILES[snapshot.auto.batteryProfile].label
          }`}
          icon={Icon.Stars}
          keywords={["auto", "switch", "ac", "battery", "automatic"]}
          accessories={[
            snapshot.auto.enabled
              ? { tag: { value: "enabled", color: Color.Green } }
              : { tag: { value: "disabled" } },
          ]}
          actions={
            <ActionPanel>
              <Action
                title={snapshot.auto.enabled ? "Disable Auto-Switch" : "Enable Auto-Switch"}
                icon={snapshot.auto.enabled ? Icon.XMarkCircle : Icon.CheckCircle}
                onAction={() => void toggleAuto(!snapshot.auto.enabled)}
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="AC Profile"
          subtitle={`${PROFILES[snapshot.auto.acProfile].label} (${
            PROFILES[snapshot.auto.acProfile].tdp
          } W)`}
          icon={Icon.Plug}
          keywords={["auto", "switch", "ac", "profile"]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Choose AC Profile"
                icon={Icon.Plug}
                target={<ProfilePicker kind="ac" />}
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="Battery Profile"
          subtitle={`${PROFILES[snapshot.auto.batteryProfile].label} (${
            PROFILES[snapshot.auto.batteryProfile].tdp
          } W)`}
          icon={Icon.Battery}
          keywords={["auto", "switch", "battery", "profile"]}
          actions={
            <ActionPanel>
              <Action.Push
                title="Choose Battery Profile"
                icon={Icon.Battery}
                target={<ProfilePicker kind="battery" />}
              />
            </ActionPanel>
          }
        />
      </List.Section>

      <List.Section title="System">
        <List.Item
          title="Open Config Folder"
          subtitle={CONFIG_DIR}
          icon={Icon.Folder}
          keywords={["config", "folder", "settings"]}
          actions={
            <ActionPanel>
              <Action.Open title="Open Config Folder" icon={Icon.Folder} target={CONFIG_DIR} />
            </ActionPanel>
          }
        />
        <List.Item
          title="About GZ302 Command Center"
          subtitle="Version 1.0.2 · MIT"
          icon={Icon.Info}
          keywords={["about", "version", "help"]}
          actions={
            <ActionPanel>
              <Action.Push
                title="About GZ302 Command Center"
                icon={Icon.Info}
                target={<AboutView />}
              />
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}
