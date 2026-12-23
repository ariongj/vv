#!/bin/bash
# Opens a simulator build of the app on an iPhone with the newest iOS installed, and fails if the app closes or its
# first screen, the sign-in, does not show. Runs on macOS: ios-launch-check.sh <path to the .app> <output folder>
set -euo pipefail

app="$1"
out="$2"
mkdir -p "$out"
bundle="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")"
echo "Built with $(/usr/libexec/PlistBuddy -c 'Print :DTSDKName' "$app/Info.plist")"

read -r udid name < <(xcrun simctl list devices available --json | node -e '
  const { devices } = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  const version = (runtime) => runtime.split("iOS-")[1].split("-").map(Number);
  const phones = Object.entries(devices)
    .filter(([runtime]) => runtime.includes(".iOS-"))
    .sort(([a], [b]) => { const [x, y] = [version(a), version(b)]; return y[0] - x[0] || (y[1] ?? 0) - (x[1] ?? 0); })
    .flatMap(([runtime, list]) => list.map((device) => ({ ...device, ios: version(runtime).join(".") })))
    .filter((device) => /^iPhone \d+/.test(device.name));
  if (!phones.length) throw new Error("No iPhone simulator is installed.");
  console.log(`${phones[0].udid} ${phones[0].name}, iOS ${phones[0].ios}`);
')
echo "Opening $bundle on $name"

xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b > /dev/null
xcrun simctl ui "$udid" appearance light
xcrun simctl install "$udid" "$app"
touch "$out/started"
pid="$(xcrun simctl launch "$udid" "$bundle" | awk '{ print $NF }')"

# The sign-in screen has one wide red button on a light page. The splash screen is red all over, and a blank page has none.
shows_sign_in() {
  sips -s format bmp "$1" --out "$out/launch.bmp" > /dev/null
  node -e '
    const picture = require("node:fs").readFileSync(process.argv[1]);
    const start = picture.readUInt32LE(10), width = picture.readInt32LE(18), height = Math.abs(picture.readInt32LE(22));
    const bytes = picture.readUInt16LE(28) / 8, stride = Math.ceil((width * bytes) / 4) * 4;
    let rows = 0;
    for (let y = 0; y < height; y += 1) {
      let red = 0;
      for (let x = 0; x < width; x += 1) {
        const at = start + y * stride + x * bytes;
        if (picture[at + 2] > 190 && picture[at + 1] < 80 && picture[at] < 90) red += 1;
      }
      if (red > width * 0.75) rows += 1;
    }
    const share = rows / height;
    console.log(`Red button: ${(share * 100).toFixed(1)}% of the height`);
    process.exit(share > 0.02 && share < 0.2 ? 0 : 1);
  ' "$out/launch.bmp"
}

result="the sign-in screen did not show"
for _ in $(seq 1 12); do
  sleep 5
  if ! ps -p "$pid" > /dev/null; then result="the app closed by itself"; break; fi
  xcrun simctl io "$udid" screenshot "$out/launch.png" 2> /dev/null
  if shows_sign_in "$out/launch.png"; then result=""; break; fi
done

# Still open a little later, not only for the first picture.
if [ -z "$result" ]; then
  sleep 10
  ps -p "$pid" > /dev/null || result="the app closed after its first screen"
  xcrun simctl io "$udid" screenshot "$out/launch.png" 2> /dev/null
fi

if [ -f "$out/launch.png" ]; then
  # The picture is small enough for the log, for readers who cannot open the run's files.
  sips -s format jpeg -s formatOptions 60 --resampleWidth 480 "$out/launch.png" --out "$out/launch.jpg" > /dev/null
  echo "::group::Picture of the first screen, as base64 JPEG"
  base64 -i "$out/launch.jpg" | fold -w 160
  echo "::endgroup::"
fi
rm -f "$out/launch.bmp"

if [ -n "$result" ]; then
  find "$HOME/Library/Logs/DiagnosticReports" -name "$(basename "$app" .app)*.ips" -newer "$out/started" -exec cp {} "$out/" \; 2> /dev/null || true
  xcrun simctl spawn "$udid" log show --last 3m --style compact --predicate "processIdentifier == $pid" 2> /dev/null | tail -n 60 || true
  for report in "$out"/*.ips; do [ -f "$report" ] && head -c 6000 "$report"; done
  echo "::error::On $name, $result."
  exit 1
fi
echo "The app opened on $name and stayed open."
xcrun simctl shutdown "$udid"
