#!/usr/bin/env node
import { getUsage, readToken } from "../src/usage.mjs";
import { formatUsage } from "../src/format.mjs";

function fail(message, hint) {
  console.error(message);
  if (hint) console.error(hint);
  process.exitCode = 1;
}

async function main() {
  if (!readToken()) {
    fail(
      "no oauth token found",
      "looked at ~/.claude/.credentials.json, macOS keychain, and $QUOTA_AWARE_TOKEN"
    );
    return;
  }

  const result = await getUsage({ force: process.argv.includes("--force") });
  if (!result) {
    fail(
      "usage endpoint unreachable and no cache available",
      "if you just ran this several times you may be rate limited; retry in a few minutes"
    );
    return;
  }

  const output = formatUsage(result.data, { stale: result.stale });
  if (!output) {
    fail("unexpected response shape from usage endpoint");
    return;
  }

  console.log(output);
}

main().catch((error) => {
  fail(`unexpected failure: ${error.message}`);
});
