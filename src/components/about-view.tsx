import {
  Action,
  ActionPanel,
  Detail,
  Icon,
  Keyboard,
  showToast,
  Toast,
} from "@vicinae/api";

const VERSION = "1.0.2";
const REPOSITORY = "https://github.com/psampir/vicinae-gz302";

const MARKDOWN = `# GZ302 Command Center

Version **${VERSION}**

Power profiles, TDP, fan curves, RGB and battery control for the ASUS ROG Flow Z13 (GZ302).

## Prerequisites

- ASUS ROG Flow Z13 (GZ302) running Linux
- \`z13ctl\` installed and its daemon running
- Vicinae 0.31 or newer
- A sudoers policy for password-less \`z13ctl\` writes (see the README)

## Notes

- Display refresh rate control is intentionally out of scope. Use your compositor for that.
- Hardware mutations require the sudoers policy; status reads do not.
- License: MIT

## Trademarks

Unofficial community extension. ASUS, ROG, Republic of Gamers and the ROG logo
are trademarks or registered trademarks of ASUSTeK Computer Inc. This project is
not affiliated with or endorsed by ASUS. See the repository's TRADEMARKS.md.
`;

export function AboutView() {
  return (
    <Detail
      navigationTitle="About GZ302 Command Center"
      markdown={MARKDOWN}
      actions={
        <ActionPanel>
          <Action.OpenInBrowser
            title="Open Repository"
            icon={Icon.Globe}
            url={REPOSITORY}
          />
          <Action.CopyToClipboard
            title="Copy Version"
            content={VERSION}
            shortcut={Keyboard.Shortcut.Common.Copy}
          />
          <Action
            title="Show Version"
            icon={Icon.Info}
            onAction={async () => {
              await showToast({
                style: Toast.Style.Success,
                title: `GZ302 Command Center ${VERSION}`,
              });
            }}
          />
        </ActionPanel>
      }
    />
  );
}
