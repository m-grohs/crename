#!/usr/bin/env node
import { readdir, rename, access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { extname } from "node:path";
import { stdin, stdout } from "node:process";
import readline from "node:readline";
import { parseArgs } from "node:util";

// Helper Functions
function isTTY() {
  return stdin.isTTY;
}

function die(msg, code = 1) {
  console.error(msg);
  process.exit(code);
}

async function exists(path) {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

function getLastNumber(str) {
  const match = str.match(/\d+(?!.*\d)/);
  return match ? match[0] : null;
}

function ask(question) {
  if (!isTTY()) {
    die("Error: overwrite prompt requires an interactive terminal.");
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    }),
  );
}

async function confirmOverwrite(name) {
  const answer = await ask(`"${name}" already exists. Overwrite? [y/N]: `);
  return /^y(es)?$/i.test(answer);
}

async function showHelp(topic = "help") {
  const map = {
    help: "../help/help.txt",
    default: "../help/help_default.txt",
    custom: "../help/help_custom.txt",
    "dry-run": "../help/help_dry-run.txt",
  };

  const file = map[topic];
  if (!file) die(`Unknown help topic: ${topic}`);

  try {
    const text = await readFile(file, "utf8");
    console.log(text);
  } catch {
    die(`Missing help file: ${file}`);
  }
}

// Default rename
async function defaultRename({ baseName, dryRun }) {
  const entries = await readdir(process.cwd(), { withFileTypes: true });

  const dirs = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  for (const dir of dirs) {
    const num = getLastNumber(dir);
    if (!num) die(`"${dir}" has no Number. Aborting.`);

    const newName = `${baseName}${num}`;

    if (await exists(newName)) {
      const ok = await confirmOverwrite(newName);
      if (!ok) process.exit(0);
    }

    if (dryRun) {
      console.log(`[dry-run] renaming "${dir}" → "${newName}"`);
    } else {
      await rename(dir, newName);
      console.log(`renaming "${dir}" → "${newName}"`);
    }
  }
}

// Custom rename
async function customRename({ baseName, startNum, dryRun }) {
  if (startNum < 0) die("Starting Number must be >= 0.");

  const entries = await readdir(process.cwd(), { withFileTypes: true });

  const files = entries
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));

  let counter = startNum;

  for (const file of files) {
    const ext = extname(file);
    const newName = `${baseName}${counter}${ext}`;

    if (await exists(newName)) {
      const ok = await confirmOverwrite(newName);
      if (!ok) process.exit(0);
    }

    if (dryRun) {
      console.log(`[dry-run] renaming "${file}" → "${newName}"`);
    } else {
      await rename(file, newName);
      console.log(`renaming "${file}" → "${newName}"`);
    }

    counter++;
  }
}

// Main Logic
async function main() {
  const parsed = parseArgs({
    args: process.argv.slice(2),
    options: {
      default: { type: "boolean", short: "d" },
      custom: { type: "boolean", short: "c" },
      help: { type: "boolean", short: "h" },
      "dry-run": { type: "boolean", short: "n" },
    },
    allowPositionals: true,
  });

  const flags = parsed.values;
  const positionals = parsed.positionals;

  const modes = ["default", "custom", "help"].filter((m) => flags[m]);

  // Interactive Fallback if no Args are present
  if (process.argv.length <= 2) {
    if (!isTTY()) die("No arguments provided and stdin is not interactive.");

    console.log(
      "Select mode:\n\n  1) Default rename\n  2) Custom rename\n  3) Help",
    );
    const choice = await ask("Choice: ");

    if (choice === "1") {
      await defaultRename({ baseName: "Chapter ", dryRun: false });
      return;
    }

    if (choice === "2") {
      const baseName = await ask("Name: ");
      const startNum = Number(await ask("Starting Number: "));
      await customRename({ baseName, startNum, dryRun: false });
      return;
    }

    await showHelp();
    return;
  }

  // Validate the Args
  if (modes.length !== 1) {
    await showHelp();
    die("Exactly one mode flag is required.");
  }

  const dryRun = flags["dry-run"] === true;

  // Execute the Flags
  if (flags.help) {
    const topic = positionals[0] || "help";
    await showHelp(topic);
    return;
  }

  if (flags.default) {
    const baseName = positionals[0] ?? "Chapter ";
    await defaultRename({ baseName, dryRun });
    return;
  }

  if (flags.custom) {
    if (positionals.length < 2) {
      die("Custom rename requires: Name + starting Number");
    }

    const baseName = positionals[0];
    const startNum = Number(positionals[1]);

    if (Number.isNaN(startNum)) die("Starting Number must be numeric.");

    await customRename({ baseName, startNum, dryRun });
    return;
  }
}

// Main Function
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
