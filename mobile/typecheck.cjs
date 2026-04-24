#!/usr/bin/env node
const { execSync } = require('child_process');
const path = require('path');
const tscPath = path.join(__dirname, 'node_modules', 'typescript', 'bin', 'tsc');
const tsconfigPath = path.join(__dirname, 'tsconfig.json');
execSync(`"${tscPath}" --noEmit --project "${tsconfigPath}"`, { stdio: 'inherit' });
