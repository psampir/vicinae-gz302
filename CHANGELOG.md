# Changelog

## 1.1.1 — 2026-12-17

- Fixed: fans got louder after sleep/resume because a custom fan curve saved
  by older versions was restored by the z13ctl daemon. Profile and fan-curve
  reset commands now run as the user through the daemon, clearing its saved
  custom state instead of leaving it for resume restore.

## 1.1.0 — 2026-12-15

- Removed: fan curve presets. The GZ302 EC enforces a firmware minimum curve
  in custom mode (minimum ~3400 RPM, rising to 100% at high temperature), so
  presets could not be quieter than firmware. Fans are firmware-managed, and
  every profile apply resets them to firmware automatic.

## 1.0.2 — 2026-12-08

- White ROG Fearless Eye icon; README follows the layout of the other Vicinae
  extensions.
- Repository renamed to `vicinae-gz302`.

## 1.0.1 — 2026-12-08

- Use the ROG Fearless Eye symbol alone as the project icon and README mark;
  larger, without the wordmark.

## 1.0.0 — 2026-12-08

Initial release.

- Seven power profiles (10–90 W) with firmware base profile, explicit TDP and
  fan-curve reset.
- TDP-aware fan curve presets.
- Keyboard and lightbar RGB control.
- Battery charge limit 80/100 %.
- Automatic AC/battery profile switching (30 s Vicinae interval).
- Status view and CLI/deeplink entrypoint.
- Unofficial community extension; ASUS and ROG trademarks belong to
  ASUSTeK Computer Inc.
