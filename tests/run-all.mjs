// Runs the browser tests through run.mjs, which runs several at once and says which passed (see
// the top of that file).
// usage: node tests/run-all.mjs [test name ...] [--jobs N] [--quiet]
//        (default: every test in this folder; the page is built first)
process.argv.splice(2, 0, 'tests');
await import('../run.mjs');
