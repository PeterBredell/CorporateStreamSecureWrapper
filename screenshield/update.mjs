#!/usr/bin/env node
// Merges an upstream T3 Code release into `core`, then regenerates the rebranded `main` from it.
//   node screenshield/update.mjs [tag]     default: upstream's latest stable release
// If the merge conflicts, resolve and commit it on `core`, then run this again.
import * as NodeChildProcess from "node:child_process";

const UPSTREAM = "https://github.com/pingdotgg/t3code.git";
const git = (...args) =>
  NodeChildProcess.execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
const succeeds = (...args) => {
  try {
    NodeChildProcess.execFileSync("git", args, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

if (git("branch", "--show-current") !== "core") stop("Switch to the core branch first.");
if (git("status", "--porcelain") !== "") stop("Commit or stash your changes first.");
// main is overwritten by generated content, so a hand-made commit there would be lost.
if (!succeeds("merge-base", "--is-ancestor", "main^2", "core")) {
  stop("main has a commit that was not generated from core. Move that change to core first.");
}

const newest = () =>
  git("ls-remote", "--tags", "--refs", "--sort=-v:refname", UPSTREAM, "v*")
    .split("\n")
    .map((line) => line.split("refs/tags/")[1])
    .find((tag) => /^v\d+\.\d+\.\d+$/.test(tag));
const tag = process.argv[2] ?? newest();
if (!tag) stop("Found no stable upstream release.");
git("fetch", "--no-tags", UPSTREAM, `refs/tags/${tag}:refs/tags/${tag}`);

if (succeeds("merge-base", "--is-ancestor", tag, "core")) {
  console.log(`core already contains ${tag}.`);
} else if (!succeeds("merge", "--no-edit", "-m", `Merge T3 Code ${tag} into core`, tag)) {
  stop(`Merging ${tag} stopped. See \`git status\`; fix and commit it, then run this again.`);
}

try {
  NodeChildProcess.execFileSync(process.execPath, ["screenshield/rebrand.mjs"], {
    stdio: "inherit",
  });
  git("add", "--update");
  const tree = git("write-tree");
  if (tree === git("rev-parse", "main^{tree}")) {
    console.log("main is already up to date.");
  } else {
    const message = `ScreenShield on T3 Code ${tag} (generated from core)`;
    git(
      "update-ref",
      "refs/heads/main",
      git("commit-tree", tree, "-p", "main", "-p", "core", "-m", message),
    );
    console.log(
      `main now holds ScreenShield on ${tag}. Check and build it before pushing; see SCREENSHIELD.md.`,
    );
  }
} finally {
  // Drops only the generated rebrand: the tree was clean when this started.
  git("reset", "--hard", "core");
}
