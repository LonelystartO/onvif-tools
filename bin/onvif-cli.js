#!/usr/bin/env node
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const tsxBin = process.platform === 'win32' ? 'tsx.cmd' : 'tsx';
const tsxPath = path.join(__dirname, '..', 'node_modules', '.bin', tsxBin);
const cliPath = path.join(__dirname, '..', 'src', 'cli.ts');

const result = spawnSync(tsxPath, [cliPath, ...process.argv.slice(2)], {
  stdio: 'inherit'
});

process.exit(result.status ?? 1);
