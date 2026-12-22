#!/usr/bin/env bash
set -euo pipefail

desktop_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
source_image=${1:-"$desktop_dir/dist/Tempo-Ride-Linux.AppImage"}
app_image="$HOME/Applications/Tempo.AppImage"
data_dir=${XDG_DATA_HOME:-"$HOME/.local/share"}
applications="$data_dir/applications"
icons="$data_dir/icons/hicolor/512x512/apps"
mime_type=x-scheme-handler/tempo-ride

for command in update-desktop-database xdg-mime; do
  if ! command -v "$command" >/dev/null; then
    printf 'Required command missing: %s\n' "$command" >&2
    exit 1
  fi
done

if [[ ! -f "$source_image" ]]; then
  printf 'AppImage missing: %s\nPass a downloaded AppImage or run pnpm dist:linux first.\n' "$source_image" >&2
  exit 1
fi

mkdir -p -- "$HOME/Applications" "$applications" "$icons"
if [[ "$source_image" -ef "$app_image" ]]; then
  chmod 0755 -- "$app_image"
else
  install -m 0755 -- "$source_image" "$app_image"
fi
# Releases up to 0.3.0 and up to 0.6.0 installed here. Launching those copies would point tempo-ride:// links back at them.
for legacy_image in "$HOME/Applications/Tempo-Ride.AppImage" "$HOME/Applications/TempoBuilder.AppImage"; do
  if [[ -f "$legacy_image" ]] && ! [[ "$legacy_image" -ef "$app_image" ]]; then
    rm -f -- "$legacy_image"
  fi
done
install -m 0644 -- "$desktop_dir/build/icons/512x512.png" "$icons/tempo-ride.png"

# Exec arguments use desktop string escaping, followed by quoted argument escaping.
# xdg-open's generic handler cannot parse a quoted Exec path, so quote only when required.
if [[ $app_image =~ ^[A-Za-z0-9/._+-]+$ ]]; then
  exec_field=$app_image
else
  exec_field="\"$(printf '%s' "$app_image" | sed 's/[\\]/\\\\\\\\/g; s/["`$]/\\\\&/g; s/%/%%/g')\""
fi
cat > "$applications/tempo-ride.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Tempo
Comment=Tempo on your desktop: ride structured workouts on your smart trainer
Exec=$exec_field %u
Icon=tempo-ride
Terminal=false
StartupWMClass=tempo-ride
Categories=Science;Sports;
MimeType=$mime_type;
ENTRY

update-desktop-database "$applications"
xdg-mime default tempo-ride.desktop "$mime_type"
if [[ $(xdg-mime query default "$mime_type") != tempo-ride.desktop ]]; then
  printf 'Installed the AppImage, but the default protocol handler could not be confirmed.\n' >&2
  exit 1
fi

printf 'Installed %s\nRegistered %s with tempo-ride.desktop\n' "$app_image" "$mime_type"
