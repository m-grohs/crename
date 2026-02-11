#!/usr/bin/env node
import { readdir, rename, access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { stdin, stdout } from 'node:process';
import readline from 'node:readline';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const version = '3.0.1';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const HELP_DIR = join(__dirname, '../help');

function exitCLI(msg, code = 1) {
	console.error(msg);
	process.exit(code);
}

// Check if a Path exists
async function checkPath(path) {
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

// Std Interface
function ask(question) {
	const rl = readline.createInterface({ input: stdin, output: stdout });
	return new Promise((resolve) =>
		rl.question(question, (answer) => {
			rl.close();
			resolve(answer.trim());
		})
	);
}

async function confirmOverwrite(name) {
	const answer = await ask(`"${name}" already exists. Overwrite? [y/N]: `);
	return /^y(es)?$/i.test(answer);
}

async function showHelp(topic = 'help') {
	if (topic !== 'help') topic = 'help_' + topic;

	const helpFile = join(HELP_DIR, `${topic}.txt`);

	if (!(await checkPath(helpFile))) {
		exitCLI(`\nUnkown help topic: "${topic}"\n`);
	}

	const content = await readFile(helpFile, 'utf8');
	console.log(content);
	exitCLI('', 0);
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
		if (!num) exitCLI(`"${dir}" has no Number. Aborting.`);

		const newName = `${baseName}${num}`;

		if (await checkPath(newName)) {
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
	if (startNum < 0) exitCLI('Starting Number must be >= 0.');

	const entries = await readdir(process.cwd(), { withFileTypes: true });

	const files = entries
		.filter((e) => e.isFile())
		.map((e) => e.name)
		.sort((a, b) => a.localeCompare(b));

	let counter = startNum;

	for (const file of files) {
		const ext = extname(file);
		const newName = `${baseName}${counter}${ext}`;

		if (await checkPath(newName)) {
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
			default: { type: 'boolean', short: 'd' },
			custom: { type: 'boolean', short: 'c' },
			help: { type: 'boolean', short: 'h' },
			'dry-run': { type: 'boolean', short: 'n' }
		},
		allowPositionals: true
	});

	const flags = parsed.values;
	const positionals = parsed.positionals;

	const modes = ['default', 'custom', 'help'].filter((m) => flags[m]);

	// Interactive Fallback if no Args are present
	if (process.argv.length <= 2) {
		const lines = [
			'*** Custom Rename CLI v' + version + ' ***\n',
			' (1) Default rename for Folders',
			' (2) Custom rename for Files',
			' (3) Help',
			' (4) Quit\n'
		];
		console.log(lines.join('\n'));

		const choice = await ask('Select renaming mode: ');

		if (choice === '1') {
			await defaultRename({ baseName: 'Chapter ', dryRun: false });
			return;
		}

		if (choice === '2') {
			const baseName = await ask('Name: ');
			const startNum = Number(await ask('Starting Number: '));
			await customRename({ baseName, startNum, dryRun: false });
			return;
		}

		if (choice === '4') {
			exitCLI('', 0);
		}

		await showHelp();
		return;
	}

	// Validate the Args
	if (modes.length !== 1) {
		await showHelp();
		exitCLI('Exactly one mode flag is required.');
	}

	// Check if dry-run flag is present
	const dryRun = flags['dry-run'] === true;

	// Execute the Flags
	if (flags.help) {
		const topic = positionals[0] || 'help';
		await showHelp(topic);
		return;
	}

	if (flags.default) {
		const baseName = positionals[0] ?? 'Chapter ';
		await defaultRename({ baseName, dryRun });
		return;
	}

	if (flags.custom) {
		if (positionals.length < 2) {
			exitCLI('Custom rename requires: Name + starting Number');
		}

		const baseName = positionals[0];
		const startNum = Number(positionals[1]);

		if (Number.isNaN(startNum)) exitCLI('Starting Number must be numeric.');

		await customRename({ baseName, startNum, dryRun });
		return;
	}
}

// Main Function
main().catch((err) => {
	console.error(err);
	process.exit(1);
});
