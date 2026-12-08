# GZ302 Command Center

A Vicinae extension for the ASUS ROG Flow Z13 (GZ302) that puts power profiles,
TDP limits, fan curves, keyboard/lightbar RGB and battery charge limits a few
keystrokes away.

This is a TypeScript/React rewrite of an older tray application. It drives
[`z13ctl`](https://github.com/psampir/z13ctl) directly and does not depend on a
desktop environment, tray implementation or specific compositor.

## Requirements

- ASUS ROG Flow Z13 (GZ302) running Linux
- [`z13ctl`](https://github.com/psampir/z13ctl) installed, with its daemon running for RGB access
- Vicinae 0.31 or newer
- Node.js 20 or newer (22 recommended) and npm
- A sudoers policy allowing password-less `z13ctl` writes (installed by the script below)

Status reads (`z13ctl status`, `z13ctl batterylimit --get`) work without root.
Every mutation uses `sudo -n`, so it fails cleanly instead of prompting when the
policy is missing.

## Install

```bash
git clone https://github.com/psampir/gz302-vicinae.git
cd gz302-vicinae
npm ci
npm run build
sudo ./scripts/install-policy.sh
```

`npm run build` compiles the extension into
`~/.local/share/vicinae/extensions/gz302-command-center`. Restart Vicinae or run
`vicinae cmd ls` to confirm that the commands were discovered.

The policy script writes `/etc/sudoers.d/gz302-command-center` with a single
rule for the absolute path of `z13ctl`. It validates the file with `visudo`
before installing it. Read the warning it prints: it grants password-less root
execution of `z13ctl` to your user.

### Development

```bash
npm run dev        # vici develop
npm run typecheck  # tsc --noEmit
npm run lint       # vici lint
```

## Commands

| Command | Entry point | Description |
| --- | --- | --- |
| GZ302 Command Center | `command-center` | Main list: status, profiles, battery, fans, RGB, auto-switch |
| GZ302 Profile | `profile` | Switch profile from the command line or a deeplink |
| GZ302 Status | `status` | Full status detail view |
| GZ302 RGB | `rgb` | Keyboard and lightbar RGB controls |
| GZ302 Auto-Switch | `auto-switch` | Background check every 30 seconds |

## Power profiles

| Profile | z13ctl base | PL1 | Notes |
| --- | --- | --- | --- |
| Emergency | `quiet` | 10 W | Minimum power for critical battery |
| Battery | `quiet` | 18 W | Quiet, low-power battery use |
| Efficient | `quiet` | 30 W | Everyday low-power work |
| Balanced | `balanced` | 40 W | Default mixed workload |
| Performance | `performance` | 55 W | Sustained CPU/GPU work |
| Gaming | `performance` | 70 W | High sustained load |
| Maximum | `performance` | 90 W | Requires `--force` for the TDP write |

Applying a profile sets the firmware base profile, writes the explicit TDP and
resets the fan curve to firmware automatic. Profile and TDP writes must succeed
before the profile is recorded; a failed fan reset is reported as a warning.

## Fan curves

Fan presets are TDP-aware. The high-TDP curves are used when PL1 is above 75 W.

| Preset | Low TDP | High TDP |
| --- | --- | --- |
| Silent | Quiet ramp from 0% | Clamped near 80% and limited |
| Balanced | Moderate ramp | Slightly stronger ramp |
| Performance | Aggressive ramp | Strongest normal ramp |
| Aggressive | Maximum cooling | Near-maximum throughout |

`Auto (firmware)` restores the firmware fan mode. `Silent` and `Balanced` are
labelled **high TDP — limited** above 75 W because their low-temperature section
is raised to protect the APU.

## RGB

The RGB view targets the keyboard, the lightbar or both:

- Static colors: white, red, green, blue, purple, yellow, orange, pink, cyan
- Brightness: off, low, medium, high
- Animations: rainbow, color cycle, breathe
- Quick actions: all off, all white, all rainbow

Lighting commands are sent directly first and retried through `sudo -n` only on
a permission or HID access error. There is no state getter, so the extension
does not display a current color.

## Battery

The charge limit can be set to 80% (longevity) or 100% (full capacity) from the
main list. The current limit is read from `z13ctl batterylimit --get`.

## Auto-switch

When enabled, the background command checks the AC state every 30 seconds and
applies the configured profile on a transition:

- Plugged in → AC profile (default `performance`, 55 W)
- On battery → battery profile (default `balanced`, 40 W)

The first run always applies the target profile. Enabling auto-switch from the
main view applies the current power source immediately. Changing the AC or
battery profile while that source is active also applies it right away.

## Configuration and state

| File | Purpose |
| --- | --- |
| `${XDG_CONFIG_HOME:-~/.config}/gz302-command-center/config.json` | Auto-switch settings |
| `${XDG_STATE_HOME:-~/.local/state}/gz302-command-center/state.json` | Last profile and AC transition marker |

Default configuration:

```json
{
  "auto": {
    "enabled": false,
    "acProfile": "performance",
    "batteryProfile": "balanced"
  }
}
```

Both files are written atomically. Invalid profile names are ignored and merged
with defaults on read.

## Command line and deeplinks

```bash
vicinae cmd launch @psampir/gz302-command-center:profile gaming
```

The `profile` command accepts `emergency`, `battery`, `efficient`, `balanced`,
`performance`, `gaming` or `maximum`. When launched from the command line it
reports the result through a desktop notification; interactive launches use a
toast.

## Troubleshooting

**`sudo -n` fails or asks for a password**
The sudoers policy is missing or points at a different `z13ctl` path. Re-run
`sudo ./scripts/install-policy.sh`. Check with
`sudo -n "$(command -v z13ctl)" status`.

**Profile or fan changes fail but status works**
Status reads do not need root; writes do. Confirm the daemon is running if RGB
commands fail, and check `z13ctl status` for device errors.

**RGB commands report a HID or permission error**
Install the policy, then run `z13ctl setup` once if udev rules are missing.

**The extension is not listed**
Run `vicinae cmd ls` and check that the build output exists in
`~/.local/share/vicinae/extensions/gz302-command-center`. Restart Vicinae after
building.

**API version mismatch**
The manifest pins `@vicinae/api` 0.31.0. Upgrade Vicinae to 0.31 or newer before
building; `vici build` reports an error if the runtime is older.

**TDP writes above 75 W are rejected**
Maximum (90 W) adds `--force` automatically. If a write still fails, check the
firmware or platform limits reported by `z13ctl tdp --get`.

## Scope

This extension is compositor-agnostic. It intentionally does **not** control
display refresh rate or panel overdrive; use your compositor or the firmware
utilities for that. It also does not depend on a tray or any desktop-specific configuration.

## License

MIT © 2026 psampir
