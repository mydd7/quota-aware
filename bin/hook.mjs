#!/usr/bin/env node
import { getUsage } from "../src/usage.mjs";
import { formatUsage } from "../src/format.mjs";

async function main() {
  const result = await getUsage();
  if (!result) return;

  const context = formatUsage(result.data, { stale: result.stale });
  if (!context) return;

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: context,
      },
    })
  );
}

main().catch(() => {
  process.exitCode = 0;
});
