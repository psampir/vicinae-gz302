import { useEffect, useState } from "react";
import {
  Action,
  ActionPanel,
  Color,
  Icon,
  List,
  Toast,
  showToast,
  useNavigation,
} from "@vicinae/api";
import { runAutoSwitch } from "../lib/auto";
import { defaultConfig, readConfig, writeConfig } from "../lib/config";
import { formatError } from "../lib/exec";
import { profileIconPath, PROFILE_LIST, PROFILES } from "../lib/profiles";
import { getSnapshot } from "../lib/snapshot";
import type { AppConfig, ProfileName } from "../lib/types";

export function ProfilePicker({ kind }: { kind: "ac" | "battery" }) {
  const { pop } = useNavigation();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [plugged, setPlugged] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const [loadedConfig, snapshot] = await Promise.all([
        readConfig(),
        getSnapshot().catch(() => null),
      ]);
      if (cancelled) return;
      setConfig(loadedConfig);
      setPlugged(snapshot?.battery.plugged ?? null);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const currentProfile: ProfileName | null = config
    ? kind === "ac"
      ? config.auto.acProfile
      : config.auto.batteryProfile
    : null;

  const choose = async (name: ProfileName) => {
    const label = kind === "ac" ? "AC" : "battery";
    const toast = await showToast({
      style: Toast.Style.Animated,
      title: `Saving ${label} profile…`,
    });

    try {
      const base = config ?? defaultConfig();
      const next: AppConfig =
        kind === "ac"
          ? { auto: { ...base.auto, acProfile: name } }
          : { auto: { ...base.auto, batteryProfile: name } };

      await writeConfig(next);
      setConfig(next);

      let message = `${PROFILES[name].label} (${PROFILES[name].tdp} W) saved`;
      let autoFailed = false;

      const isCurrentSource = kind === "ac" ? plugged === true : plugged === false;
      if (next.auto.enabled && isCurrentSource) {
        const result = await runAutoSwitch({ force: true });
        if (result.switched && result.target) {
          message += `; applied ${result.target.label} (${result.target.tdp} W)`;
        } else if (result.reason === "error" && result.error) {
          autoFailed = true;
          message += `; auto-switch failed: ${formatError(result.error)}`;
        }
      }

      toast.style = autoFailed ? Toast.Style.Failure : Toast.Style.Success;
      toast.title = autoFailed
        ? "Profile saved, but auto-switch failed"
        : "Auto-switch profile saved";
      toast.message = message;
      pop();
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "Could not save profile";
      toast.message = formatError(error);
    }
  };

  if (!config) {
    return (
      <List isLoading navigationTitle={kind === "ac" ? "AC Profile" : "Battery Profile"}>
        <List.EmptyView
          title="Loading auto-switch settings"
          icon={Icon.Stars}
        />
      </List>
    );
  }

  return (
    <List
      navigationTitle={kind === "ac" ? "AC Profile" : "Battery Profile"}
      searchBarPlaceholder="Search profiles…"
    >
      <List.Section
        title={kind === "ac" ? "Profile used on AC power" : "Profile used on battery"}
      >
        {PROFILE_LIST.map((definition) => {
          const active = definition.name === currentProfile;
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
              ]}
              active={active}
              accessories={
                active
                  ? [{ tag: { value: "current", color: Color.Green } }]
                  : [{ tag: { value: `${definition.tdp} W` } }]
              }
              actions={
                <ActionPanel>
                  <Action
                    title={`Use ${definition.label} for ${
                      kind === "ac" ? "AC power" : "battery"
                    }`}
                    icon={Icon.CheckCircle}
                    onAction={() => void choose(definition.name)}
                  />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
    </List>
  );
}
