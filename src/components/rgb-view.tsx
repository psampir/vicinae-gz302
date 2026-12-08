import { useState } from "react";
import {
  Action,
  ActionPanel,
  Icon,
  List,
  Toast,
  showToast,
} from "@vicinae/api";
import { formatError } from "../lib/exec";
import {
  allOff,
  allRainbow,
  allWhite,
  RGB_BRIGHTNESS_LEVELS,
  RGB_COLORS,
  RGB_DEVICES,
  setBreathe,
  setBrightness,
  setColorCycle,
  setRainbow,
  setStaticColor,
  type RgbBrightness,
  type RgbDevice,
} from "../lib/rgb";
import type { MutationResult } from "../lib/types";

const BRIGHTNESS_LABELS: Record<RgbBrightness, string> = {
  off: "Off",
  low: "Low",
  medium: "Medium",
  high: "High",
};

export function RgbView() {
  const [device, setDevice] = useState<RgbDevice>("all");

  const deviceLabel =
    RGB_DEVICES.find((entry) => entry.name === device)?.label ?? "All Devices";

  const run = async (
    title: string,
    success: string,
    action: () => Promise<MutationResult>,
  ) => {
    const toast = await showToast({
      style: Toast.Style.Animated,
      title,
    });

    try {
      const result = await action();
      if (result.ok) {
        toast.style = Toast.Style.Success;
        toast.title = success;
        if (result.error) toast.message = result.error;
      } else {
        toast.style = Toast.Style.Failure;
        toast.title = "RGB command failed";
        toast.message = formatError(result.error);
      }
    } catch (error) {
      toast.style = Toast.Style.Failure;
      toast.title = "RGB command failed";
      toast.message = formatError(error);
    }
  };

  return (
    <List
      navigationTitle="GZ302 RGB"
      searchBarPlaceholder="Search colors, brightness, animations…"
      searchBarAccessory={
        <List.Dropdown
          tooltip="RGB device"
          value={device}
          onChange={(value) => setDevice(value as RgbDevice)}
        >
          {RGB_DEVICES.map((entry) => (
            <List.Dropdown.Item
              key={entry.name}
              title={entry.label}
              value={entry.name}
              icon={entry.name === "keyboard" ? Icon.Keyboard : Icon.LightBulb}
            />
          ))}
        </List.Dropdown>
      }
    >
      <List.Section title="Colors" subtitle={`Static color on ${deviceLabel}`}>
        {RGB_COLORS.map((color) => (
          <List.Item
            key={color.hex}
            title={color.label}
            subtitle={`#${color.hex}`}
            icon={{ source: Icon.CircleFilled, tintColor: `#${color.hex}` }}
            keywords={["color", "rgb", color.label.toLowerCase(), color.hex]}
            actions={
              <ActionPanel>
                <Action
                  title={`Set ${color.label}`}
                  icon={{ source: Icon.CircleFilled, tintColor: `#${color.hex}` }}
                  onAction={() =>
                    void run(
                      `Setting ${deviceLabel} to ${color.label}…`,
                      `${deviceLabel}: ${color.label}`,
                      () => setStaticColor(device, color.hex),
                    )
                  }
                />
                <Action.CopyToClipboard title="Copy Hex Color" content={color.hex} />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      <List.Section title="Brightness" subtitle={deviceLabel}>
        {RGB_BRIGHTNESS_LEVELS.map((level) => (
          <List.Item
            key={level}
            title={BRIGHTNESS_LABELS[level]}
            icon={level === "off" ? Icon.LightBulbOff : Icon.LightBulb}
            keywords={["brightness", level]}
            actions={
              <ActionPanel>
                <Action
                  title={`Set Brightness: ${BRIGHTNESS_LABELS[level]}`}
                  icon={Icon.LightBulb}
                  onAction={() =>
                    void run(
                      `Setting ${deviceLabel} brightness to ${BRIGHTNESS_LABELS[level]}…`,
                      `${deviceLabel} brightness: ${BRIGHTNESS_LABELS[level]}`,
                      () => setBrightness(device, level),
                    )
                  }
                />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      <List.Section title="Animations" subtitle={deviceLabel}>
        <List.Item
          title="Rainbow"
          subtitle="Smooth color cycle across all keys"
          icon={Icon.Stars}
          keywords={["rainbow", "animation", "rgb"]}
          actions={
            <ActionPanel>
              <Action
                title={`Start Rainbow on ${deviceLabel}`}
                icon={Icon.Stars}
                onAction={() =>
                  void run(
                    `Starting rainbow on ${deviceLabel}…`,
                    `${deviceLabel}: rainbow`,
                    () => setRainbow(device),
                  )
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="Color Cycle"
          subtitle="Cycle through the full color wheel"
          icon={Icon.ArrowClockwise}
          keywords={["cycle", "animation", "rgb"]}
          actions={
            <ActionPanel>
              <Action
                title={`Start Color Cycle on ${deviceLabel}`}
                icon={Icon.ArrowClockwise}
                onAction={() =>
                  void run(
                    `Starting color cycle on ${deviceLabel}…`,
                    `${deviceLabel}: color cycle`,
                    () => setColorCycle(device),
                  )
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="Breathe"
          subtitle="White to blue breathing animation"
          icon={Icon.Waveform}
          keywords={["breathe", "breathing", "animation", "rgb"]}
          actions={
            <ActionPanel>
              <Action
                title={`Start Breathing on ${deviceLabel}`}
                icon={Icon.Waveform}
                onAction={() =>
                  void run(
                    `Starting breathing animation on ${deviceLabel}…`,
                    `${deviceLabel}: breathing (white → blue)`,
                    () => setBreathe(device, "FFFFFF", "0000FF"),
                  )
                }
              />
            </ActionPanel>
          }
        />
      </List.Section>

      <List.Section title="Quick Actions">
        <List.Item
          title="All Off"
          subtitle="Turn off keyboard and lightbar"
          icon={Icon.LightBulbOff}
          keywords={["off", "dark", "quick"]}
          actions={
            <ActionPanel>
              <Action
                title="Turn All Lighting Off"
                icon={Icon.LightBulbOff}
                onAction={() =>
                  void run("Turning lighting off…", "All lighting off", allOff)
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="All White"
          subtitle="White static color on both devices"
          icon={Icon.LightBulb}
          keywords={["white", "quick"]}
          actions={
            <ActionPanel>
              <Action
                title="Set All Lighting to White"
                icon={Icon.LightBulb}
                onAction={() =>
                  void run("Setting all lighting to white…", "All lighting set to white", allWhite)
                }
              />
            </ActionPanel>
          }
        />
        <List.Item
          title="All Rainbow"
          subtitle="Rainbow animation on both devices"
          icon={Icon.Stars}
          keywords={["rainbow", "quick"]}
          actions={
            <ActionPanel>
              <Action
                title="Start Rainbow on Both Devices"
                icon={Icon.Stars}
                onAction={() =>
                  void run("Starting rainbow on both devices…", "All devices: rainbow", allRainbow)
                }
              />
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}
