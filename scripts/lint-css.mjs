import console from 'node:console';
import { globSync, readFileSync } from 'node:fs';
import process from 'node:process';

const maxLength = 100;

for (const file of globSync('src/**/*.css')) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  for (const [index, line] of lines.entries()) {
    const length = [...line.replaceAll('\t', '    ')].length;
    if (length <= maxLength) continue;
    console.error(`${file}:${index + 1} Line has ${length} characters (maximum ${maxLength}).`);
    process.exitCode = 1;
  }
}
