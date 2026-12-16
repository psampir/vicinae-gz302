# AGENTS.md — gz302-vicinae (Vicinae GZ302 Command Center)

Unofficial Vicinae extension for the ASUS ROG Flow Z13 (GZ302). It drives
`z13ctl` (installed: 1.1.6) directly; there is no other backend.

## Source of truth

- `src/` — TypeScript sources; `package.json` is the Vicinae manifest.
- `src/lib/profiles.ts` — the seven power profiles; **every profile apply ends
  with `z13ctl fancurve --reset`** (fans return to firmware automatic).
- `src/lib/snapshot.ts` — parses `z13ctl status`; fan RPM/mode are display-only.
- There is **no fan-curve feature** (removed in 1.1.0, see Traps).

## Build and verify

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # vici lint (manifest)
npm run build       # vici build; installs to ~/.local/share/vicinae/extensions/gz302-command-center
vicinae cmd ls | grep gz302
```

Smoke test the installed bundle end-to-end (applies Gaming 70 W and resets
fans to auto):

```bash
vicinae cmd launch @psampir/gz302-command-center:profile gaming
z13ctl status   # expect: mode auto, TDP 70/70/70
```

## Release

- Tag `vX.Y.Z` (lightweight) on the release commit. Build, then tar the
  installed bundle directory (`gz302-command-center/`) and add `SHA256SUMS`.
- GitHub release notes contain **only that version's section** extracted from
  `CHANGELOG.md`, never the whole file:

  ```bash
  awk -v ver="1.1.0" '$0 ~ "^## " ver " " {f=1} /^## / && !($0 ~ "^## " ver " ") {f=0} f' CHANGELOG.md
  ```

  `CHANGELOG.md` itself stays cumulative; the release page is per-version.
- Assets on the release: `gz302-command-center-<version>.tar.gz` and
  `SHA256SUMS`. Publishing (tag push + `gh release create`) is the
  maintainer's step.

## Access quirks (agent shells)

- Agent shells cannot run `sudo` (sandbox rejects it). The extension uses
  `sudo -n` via the NOPASSWD policy from `scripts/install-policy.sh` for TDP
  and battery-limit writes.
- `z13ctl fancurve` and `z13ctl profile` work **without** sudo: the hwmon
  `pwm*_enable`/`asus_custom_fan_curve` files and `platform_profile` are
  group-writable (`root:users`, and the user is in `users`). The extension
  runs them user-first so they reach the daemon socket and update daemon state
  (`--set`/`--reset` via daemon clear saved `fan_curve`).
- TDP writes are root-only (`ppt_pl1_spl` is 0644 root) — those need the
  extension's `sudo -n` path. Running `z13ctl` under sudo loses
  `XDG_RUNTIME_DIR`, so it bypasses the user daemon socket and does not update
  `~/.local/state/z13ctl/state.json`.
- hwmon numbers are unstable across boots: find devices by `name`
  (`asus` = RPM readings, `asus_custom_fan_curve` = curve points).
- Fan RPM responds with ~15–20 s lag after a curve/mode change; sample for at
  least 30 s before concluding anything from RPM readings.
- `z13ctl` commands route through the user daemon (`z13ctl daemon`, state in
  `~/.local/state/z13ctl/state.json`); journal: `journalctl --user -u z13ctl`.

## Traps

- **Do not reintroduce custom fan-curve presets.** Hardware testing (flat
  curves at several PWM levels, hot-swap probes, load ramps) showed the GZ302
  EC enforces a firmware minimum curve in custom mode: a ~3400 RPM floor and
  the factory curve of the active policy as a minimum, reaching 100% duty
  under sustained load. Presets saturated to max and were never quieter than
  firmware auto. Fans are firmware-managed; see README → Troubleshooting.
- A profile change (`platform_profile` write) makes the kernel drop custom
  fan curves silently — one reason profile apply always ends with
  `fancurve --reset` instead of trusting prior state.
- **Never invoke profile/fan-curve mutations via sudo.** sudo bypasses the user
  daemon socket, leaving a saved `profile: "custom"` + `fan_curve` in
  `~/.local/state/z13ctl/state.json`; on sleep/resume the daemon restores that
  curve ("resume: fan curve restored") and fans get louder until a profile is
  re-applied through the daemon.
- `z13ctl status` TDP line shows last-written PPT values; firmware may have
  re-applied its own limits after a `platform_profile` write.

## Conventions

- Code and docs in English; commit messages English, Conventional-Commits style.
- Version lives in `package.json`, `src/components/about-view.tsx` (`VERSION`),
  the About subtitle in `src/command-center.tsx`, README tarball name, and
  CHANGELOG — bump all of them together.
- Publishing (push/release) is the maintainer's step; do not push unasked.
