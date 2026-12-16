<p align="left">
  <img src="assets/extension_icon.png" width="96" height="96" alt="Vicinae GZ302 Command Center icon">
</p>

# Vicinae GZ302 Command Center

Unofficial community extension for the ASUS ROG Flow Z13 (GZ302).

A Vicinae extension that puts power profiles, TDP limits,
keyboard/lightbar RGB and battery charge limits a few keystrokes away. It drives
[`z13ctl`](https://github.com/dahui/z13ctl) directly and does not depend on a
specific desktop environment or compositor.

> Unofficial community project. ASUS, ROG, Republic of Gamers and the ROG logo
> are trademarks of ASUSTeK Computer Inc. This project is not affiliated with or
> endorsed by ASUS. See [TRADEMARKS.md](TRADEMARKS.md).

## Requirements

- ASUS ROG Flow Z13 (GZ302) running Linux
- [`z13ctl`](https://github.com/dahui/z13ctl) installed, with its daemon running for RGB access
- Vicinae 0.31 or newer
- Node.js 20 or newer (22 recommended) and npm
- A sudoers policy allowing password-less `z13ctl` writes (installed by the script below)

Status reads (`z13ctl status`, `z13ctl batterylimit --get`) work without root.
Base-profile changes and the fan-curve reset run as your user through the
`z13ctl` daemon so its saved state stays in sync; TDP and battery-limit writes,
and RGB commands when device permissions are missing, use `sudo -n` and fail
cleanly instead of prompting when the policy is missing.

## Install

### Prebuilt bundle

Download `gz302-command-center-1.1.0.tar.gz` from the
[latest release](https://github.com/psampir/vicinae-gz302/releases/latest), then:

```bash
mkdir -p ~/.local/share/vicinae/extensions
tar -xzf gz302-command-center-1.1.0.tar.gz -C ~/.local/share/vicinae/extensions
```

The archive contains a `gz302-command-center/` directory with the compiled
bundle and assets. The release also ships `SHA256SUMS`; verify with
`sha256sum -c SHA256SUMS`. Vicinae discovers it without a restart; run
`vicinae cmd ls | grep gz302` to confirm.

The prebuilt bundle does not include the sudoers setup script. Use the
`scripts/install-policy.sh` from a source checkout for the one-time policy, or
add the equivalent `NOPASSWD` rule for `z13ctl`.

### From source

```bash
git clone https://github.com/psampir/vicinae-gz302.git
cd vicinae-gz302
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
| GZ302 Command Center | `command-center` | Main list: status, profiles, battery, RGB, auto-switch |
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
resets the fan curve to firmware automatic. The base-profile write and fan reset
go through the user `z13ctl` daemon, which clears any saved custom fan curve so
it is not restored after sleep/resume. Profile and TDP writes must succeed
before the profile is recorded; a failed fan reset is reported as a warning.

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

**Custom fan curves were removed**
Hardware testing showed the GZ302 EC enforces a firmware minimum fan curve in
custom mode (minimum ~3400 RPM, rising to 100% under sustained load), so custom
presets could not be quieter than firmware and saturated to maximum under load.
Fans are therefore always firmware-managed, and every profile change resets
them to firmware automatic (`z13ctl fancurve --reset`).

**Fans get louder after sleep/resume**
Older versions saved a custom fan curve in z13ctl's state; if that state was
left behind, the z13ctl daemon restored the curve on resume. Re-apply any
profile with the current extension, or run `z13ctl profile --set performance`
and `z13ctl fancurve --reset` as your user (without `sudo`), to clear it.

**RGB commands report a HID or permission error**
Install the policy, then run `z13ctl setup` once if udev rules are missing.

**The extension is not listed**
Run `vicinae cmd ls` and check that the build output exists in
`~/.local/share/vicinae/extensions/gz302-command-center`. Restart Vicinae after
building.

**API version mismatch**
The manifest pins `@vicinae/api` 0.31.0. Keep the API package in sync with the
installed Vicinae version and rebuild after upgrading Vicinae.

**TDP writes above 75 W are rejected**
Maximum (90 W) adds `--force` automatically. If a write still fails, check the
firmware or platform limits reported by `z13ctl tdp --get`.

## Scope

This extension is compositor-agnostic. It intentionally does **not** control
display refresh rate or panel overdrive; use your compositor or the firmware
utilities for that. It does not depend on any desktop-specific configuration.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT © 2026 psampir

The MIT license applies to the source code. ASUS, ROG, Republic of Gamers and
the ROG logo are trademarks or registered trademarks of ASUSTeK Computer Inc.;
see [TRADEMARKS.md](TRADEMARKS.md).
