#!/usr/bin/env node
// Validate one or more cards: structure (JSON Schema), meaning, and built-in checks.
// Usage: node tools/validate.mjs cards/*.yaml
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { load as yamlLoad } from 'js-yaml';
import Ajv2020 from 'ajv/dist/2020.js';
import { validateCard } from '../src/validate.js';

const schema = JSON.parse(readFileSync(new URL('../schema/card.schema.json', import.meta.url)));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(schema);

export function loadCard(path) {
  return yamlLoad(readFileSync(path, 'utf8'));
}

export function checkFile(path) {
  let card;
  try { card = loadCard(path); } catch (e) { return [`YAML: ${e.message.split('\n')[0]}`]; }
  const problems = [];
  if (!validateSchema(card)) {
    for (const e of validateSchema.errors) problems.push(`schema ${e.instancePath || '/'} ${e.message}`);
    return problems;
  }
  return validateCard(card);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.slice(2);
  if (files.length === 0) {
    console.error('Usage: node tools/validate.mjs <card.yaml> [...]');
    process.exit(2);
  }
  let failed = 0;
  for (const f of files) {
    const problems = checkFile(f);
    if (problems.length) {
      failed++;
      console.log(`✗ ${f}`);
      problems.forEach((p) => console.log(`    ${p}`));
    } else {
      console.log(`✓ ${f}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
