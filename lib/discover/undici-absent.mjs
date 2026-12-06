// Stand-in for the `undici` package, which career-ops' vendored HTTP transport (lib/discover/careerops/upstream/
// providers/_http.mjs) imports on demand. Importing this throws, so upstream's own fallback runs: Node's built-in fetch,
// with upstream's DNS-level address guard still applied. Wired by `turbopack.resolveAlias` in next.config.ts.
// To use upstream's undici transport instead: add `undici` to package.json and remove that alias.
throw new Error("undici is not installed in this app; career-ops' transport falls back to the built-in fetch");
