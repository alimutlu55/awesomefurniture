/**
 * The business profile generator (B91): every profile states every setting, and this writes them. Each write is a
 * reviewed diff in a repo file. See docs/business-studios.md#the-profile.
 */

/** A profile as the repo keeps it: two-space JSON, ending as the file it replaces ended (with or without a newline). */
export function profileText(profile: object, before = ''): string {
  return JSON.stringify(profile, null, 2) + (before.endsWith('\n') ? '\n' : '');
}

const USAGE = 'Usage: npm run profile -- <mode>';

function main([mode]: readonly string[]) {
  throw new Error(mode ? `Unknown mode ${mode}. ${USAGE}` : USAGE);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
