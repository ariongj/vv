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

cat > "$out/read.swift" <<'SWIFT'
import Foundation
import Vision
let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([request])
for line in request.results ?? [] { print(line.topCandidates(1).first?.string ?? "") }
SWIFT
swiftc -O "$out/read.swift" -o "$out/read"

result="the sign-in screen did not show"
for _ in $(seq 1 12); do
  sleep 5
  if ! ps -p "$pid" > /dev/null; then result="the app closed by itself"; break; fi
  xcrun simctl io "$udid" screenshot "$out/launch.png" 2> /dev/null
  "$out/read" "$out/launch.png" > "$out/launch.txt" || true
  if grep -qi "se erdhe" "$out/launch.txt"; then result=""; break; fi
done

# Still open a little later, not only for the first picture.
if [ -z "$result" ]; then
  sleep 10
  ps -p "$pid" > /dev/null || result="the app closed after its first screen"
  xcrun simctl io "$udid" screenshot "$out/launch.png" 2> /dev/null
fi

echo "Text on the screen:"
cat "$out/launch.txt" 2> /dev/null || true
if [ -f "$out/launch.png" ]; then
  # The picture is small enough for the log, for readers who cannot open the run's files.
  sips -s format jpeg -s formatOptions 60 --resampleWidth 480 "$out/launch.png" --out "$out/launch.jpg" > /dev/null
  echo "::group::Picture of the first screen, as base64 JPEG"
  base64 -i "$out/launch.jpg" | fold -w 160
  echo "::endgroup::"
fi
rm -f "$out/read" "$out/read.swift"

if [ -n "$result" ]; then
  find "$HOME/Library/Logs/DiagnosticReports" -name '*.ips' -newer "$out/started" -exec cp {} "$out/" \; 2> /dev/null || true
  xcrun simctl spawn "$udid" log show --last 3m --style compact --predicate "processIdentifier == $pid" 2> /dev/null | tail -n 60 || true
  for report in "$out"/*.ips; do [ -f "$report" ] && head -c 6000 "$report"; done
  echo "::error::On $name, $result."
  exit 1
fi
echo "The app opened on $name and stayed open."
xcrun simctl shutdown "$udid"
