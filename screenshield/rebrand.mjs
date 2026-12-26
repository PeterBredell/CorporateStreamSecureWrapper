#!/usr/bin/env node
// Turns the T3 Code source tree into ScreenShield. Run on a clean `core` checkout; see SCREENSHIELD.md.
// Every exact edit must match exactly once, so an upstream change here stops the update instead of shipping half a rebrand.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const here = import.meta.dirname;
const root = NodePath.dirname(here);
const tracked = NodeChildProcess.execFileSync(
  "git",
  ["ls-files", "apps/web", "apps/desktop", "assets", "scripts", "packages/client-runtime/src"],
  { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 },
).split("\n");

const read = (file) => NodeFS.readFileSync(NodePath.join(root, file), "utf8");
// Rename over the target: Windows refuses to truncate a file another process has mapped.
const write = (file, text) => {
  const target = NodePath.join(root, file);
  NodeFS.writeFileSync(`${target}.tmp`, text);
  NodeFS.renameSync(`${target}.tmp`, target);
};
const copy = (from, to) => {
  const target = NodePath.join(root, to);
  NodeFS.copyFileSync(NodePath.join(here, from), `${target}.tmp`);
  NodeFS.renameSync(`${target}.tmp`, target);
};

const EDITS = {
  "apps/desktop/package.json": [
    ['"productName": "T3 Code (Beta)"', '"productName": "ScreenShield"'],
  ],
  "apps/desktop/src/app/DesktopEnvironment.ts": [
    [
      "displayName: `${APP_BASE_NAME} (${stageLabel})`",
      'displayName: `${APP_BASE_NAME} (${stageLabel === "Beta" ? "Unofficial" : stageLabel})`',
    ],
    [
      '"com.t3tools.t3code.dev" : "com.t3tools.t3code"',
      '"dev.screenshield.app.dev" : "dev.screenshield.app"',
    ],
  ],
  // Never import an official T3 Code install's data.
  "apps/desktop/src/app/DesktopLegacyLocalStorage.ts": [
    ['["T3 Code (Alpha)", "t3code"]', '["ScreenShield (legacy)"]'],
  ],
  "apps/desktop/src/app/DesktopUserData.ts": [
    [
      'current: "t3code-dev", legacy: "T3 Code (Dev)"',
      'current: "screenshield-dev", legacy: "ScreenShield (Dev, legacy)"',
    ],
    [
      'current: "t3code-v2", legacy: "T3 Code (Alpha)"',
      'current: "screenshield", legacy: "ScreenShield (legacy)"',
    ],
    ['"t3code", "Local State"', '"screenshield-none", "Local State"'],
  ],
  "apps/desktop/src/app/DesktopStatePaths.ts": [
    ['input.homeDirectory, ".t3"', 'input.homeDirectory, ".screenshield"'],
  ],
  "apps/server/src/os-jank.ts": [
    ['HostProcess.HomeDirectory, ".t3"', 'HostProcess.HomeDirectory, ".screenshield"'],
  ],
  "apps/web/index.html": [["<title>T3 Code</title>", "<title>ScreenShield (unofficial)</title>"]],
  "apps/web/src/components/sidebar/SidebarChrome.tsx": [
    [
      '<T3Wordmark aria-label="T3" className="h-[1cap] w-auto shrink-0" />',
      '<T3Wordmark aria-label="ScreenShield" className="size-[1.15em] shrink-0" />',
    ],
    [
      '{/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}\n        {"Code"}',
      '{"ScreenShield"}',
    ],
    [
      '<SidebarFooter className="@container">\n',
      `<SidebarFooter className="@container">
      <p className="px-2 text-3xs leading-tight text-muted-foreground">
        <T>
          Unofficial fork of T3&nbsp;Code. Not affiliated with, endorsed by, or maintained by T3
          Tools, Inc.
        </T>
      </p>
`,
    ],
  ],
  "apps/web/src/components/ui/standalone-page.tsx": [
    [
      `{/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
          <span className="text-lg font-medium tracking-tight">Code</span>`,
      '<span className="text-lg font-medium tracking-tight">ScreenShield</span>',
    ],
  ],
  "scripts/build-desktop-artifact.ts": [
    ['DESKTOP_APP_ID = "com.t3tools.t3code"', 'DESKTOP_APP_ID = "dev.screenshield.app"'],
    ['"T3-Code-${version}-${arch}.${ext}"', '"ScreenShield-unofficial-${version}-${arch}.${ext}"'],
  ],
};

for (const [file, edits] of Object.entries(EDITS)) {
  let text = read(file).replaceAll("\r\n", "\n");
  for (const [from, to] of edits) {
    const found = text.split(from).length - 1;
    if (found !== 1) throw new Error(`${file}: expected 1 match, found ${found}, for: ${from}`);
    text = text.replace(from, () => to);
  }
  write(file, text);
}

// Translation catalogs are keyed by a hash of the English text, so renamed strings fall back to English.
const branded = tracked.filter(
  (file) =>
    file === "scripts/build-desktop-artifact.ts" ||
    file === "apps/web/index.html" ||
    file === "apps/web/public/manifest.webmanifest" ||
    (/^apps\/(web|desktop)\/(src|test)\//.test(file) &&
      /\.tsx?$/.test(file) &&
      !file.includes("/translations/")),
);
for (const file of branded) {
  const text = read(file);
  const renamed = text.replaceAll("T3 Code", "ScreenShield");
  if (renamed !== text) write(file, renamed);
}

// Client copy that web shares with mobile. Only `msg` text: other strings here must match what servers send.
for (const file of tracked) {
  if (!/^packages\/client-runtime\/src\/.*\.tsx?$/.test(file) || file.includes(".test.")) continue;
  const text = read(file);
  const renamed = text.replace(/\bmsg(\(\{[^}]*\}\))?(`[^`]*`|\(\s*"[^"]*",?\s*\))/g, (message) =>
    message.replaceAll("T3 Code", "ScreenShield"),
  );
  if (renamed !== text) write(file, renamed);
}

// Upstream tests that assert the names and folders changed above.
const TEST_RENAMES = [
  ["ScreenShield (Beta)", "ScreenShield (Unofficial)"],
  ["ScreenShield (Alpha)", "ScreenShield (legacy)"],
  ["ScreenShield (${stage})", 'ScreenShield (${stage === "Beta" ? "Unofficial" : stage})'],
  ["t3code-v2", "screenshield"],
  ["/tmp/app-data/t3code-dev", "/tmp/app-data/screenshield-dev"],
  ["/Users/alice/.t3/", "/Users/alice/.screenshield/"],
  ['each(["t3code", ', 'each(["screenshield-none", '],
];
for (const file of tracked) {
  if (!/^apps\/desktop\/src\/app\/.*\.test\.ts$/.test(file)) continue;
  const text = read(file);
  const renamed = TEST_RENAMES.reduce((all, [from, to]) => all.replaceAll(from, to), text);
  if (renamed !== text) write(file, renamed);
}

const replaceIn = (file, from, to) => write(file, read(file).replaceAll(from, to));
replaceIn("scripts/build-desktop-artifact.test.ts", "com.t3tools.t3code", "dev.screenshield.app");
replaceIn(
  "scripts/build-desktop-artifact.test.ts",
  String.raw`com\.t3tools\.t3code`,
  String.raw`dev\.screenshield\.app`,
);
replaceIn("packages/client-runtime/src/connection/diagnosis.test.ts", "T3 Code", "ScreenShield");

const iconFor = (file) => {
  if (file.endsWith(".svg")) return "logo.svg";
  if (file.endsWith(".ico")) return "icon.ico";
  const size = /(1024|512|192|180|32|16)(x\d+)?\.png$/.exec(file)?.[1];
  if (size) return `icon-${size}.png`;
  if (NodePath.basename(file) === "apple-touch-icon.png") return "icon-180.png";
  throw new Error(`No ScreenShield icon for ${file}; add one to screenshield/icons`);
};
for (const file of tracked) {
  if (/^(assets|apps\/web\/public)\/.*\.(png|ico|svg)$/.test(file))
    copy(`icons/${iconFor(file)}`, file);
}

copy("T3Wordmark.tsx.txt", "apps/web/src/components/T3Wordmark.tsx");
copy("t3WordmarkPath.ts.txt", "apps/web/src/components/t3WordmarkPath.ts");
copy("README.md", "README.md");
