// Puts the setup page beside the pages that build.mjs made.
import { cpSync } from 'node:fs';
cpSync('desktop/setup', 'dist/setup', { recursive: true });
