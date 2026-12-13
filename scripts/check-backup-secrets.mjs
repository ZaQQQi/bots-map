import { readFileSync } from 'node:fs';
import { scanSecrets } from './secret-scan.mjs';

try {
  const input = JSON.parse(readFileSync(0, 'utf8'));
  if (!Array.isArray(input.packages) || input.packages.some((item) => typeof item !== 'string')) {
    throw new Error('нужен массив текстов packages');
  }
  input.packages.forEach((text, index) => scanSecrets(text, `пакет ${index + 1}`));
  console.log('Пакеты прошли проверку на секреты.');
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
