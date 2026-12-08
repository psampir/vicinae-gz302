#!/usr/bin/env bash
set -euo pipefail

# Install a sudoers policy that allows the invoking user to run z13ctl as root
# without a password. This is required for profile, TDP, fan curve, charge limit
# and RGB writes performed by the extension.

SUDOERS_FILE="/etc/sudoers.d/gz302-command-center"

if [[ ${EUID} -ne 0 ]]; then
  echo "ERROR: this script must be run as root." >&2
  echo "Run it with: sudo ./scripts/install-policy.sh" >&2
  exit 1
fi

REAL_USER="${SUDO_USER:-}"
if [[ -z "${REAL_USER}" || "${REAL_USER}" == "root" ]]; then
  echo "ERROR: could not detect the invoking user (SUDO_USER is empty)." >&2
  echo "Run the script through sudo as a regular user, not from a root shell." >&2
  exit 1
fi

Z13CTL_PATH="$(command -v z13ctl || true)"
if [[ -z "${Z13CTL_PATH}" ]]; then
  echo "ERROR: z13ctl was not found in PATH." >&2
  echo "Install z13ctl first, then run this script again." >&2
  exit 1
fi

echo "Configuring password-less z13ctl access"
echo "  User:    ${REAL_USER}"
echo "  z13ctl:  ${Z13CTL_PATH}"
echo
echo "WARNING: this grants ${REAL_USER} passwordless root execution of z13ctl."
echo "That includes TDP, fan curve, battery limit and RGB writes. Only install"
echo "this policy on a machine you control."
echo

TMPFILE="$(mktemp)"
trap 'rm -f "${TMPFILE}"' EXIT

cat >"${TMPFILE}" <<EOF
# GZ302 Command Center — password-less z13ctl access.
${REAL_USER} ALL=(root) NOPASSWD: ${Z13CTL_PATH}
EOF

if ! visudo -c -f "${TMPFILE}" >/dev/null; then
  echo "ERROR: the generated sudoers file is invalid; nothing was installed." >&2
  exit 1
fi

install -o root -g root -m 0440 "${TMPFILE}" "${SUDOERS_FILE}"

echo "Installed ${SUDOERS_FILE}."
echo "Test it with: sudo -n ${Z13CTL_PATH} status"
