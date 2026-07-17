# quota-aware

Claude Code hook that puts your real 5h and weekly quota usage into the model's context on every prompt.

Other tools estimate the 5h block from the local JSONL transcripts and drift (measured 2h off on the reset time). This reads what the server returns, the same numbers `/usage` shows.

Past 80% it also injects instructions to sequence work around the reset: front-load research and planning, don't start edits that can't land before the cut, leave a resumable state, resume after. It does not tell the model to throttle.

## Setup

1. Node 18+, Claude Code logged in with OAuth (not an API key).

2. Check it can read the quota:

```
git clone https://github.com/mydd7/quota-aware
cd quota-aware
node bin/check.mjs
```

Output:

```
session (5h): 59% used, resets in 3h42 (03:59 PM) | week (7d): 53% used, resets in 9h42 (09:59 PM)
```

3. Install the hook:

```
node install.mjs
```

Backs up `~/.claude/settings.json` to `.bak`, idempotent. Manual equivalent:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node \"/absolute/path/to/quota-aware/bin/hook.mjs\"", "timeout": 10 }] }
    ]
  }
}
```

4. Restart Claude Code.

## Uninstall

Remove the `UserPromptSubmit` entry from `~/.claude/settings.json`, or restore the `.bak`.

## How it works

```
GET https://api.anthropic.com/api/oauth/usage
Authorization: Bearer <token>
anthropic-beta: oauth-2025-04-20
```

Response is cached 10 min in the temp dir. Hit ~65ms, miss ~250ms.

- Cache is dropped as soon as a cached `resets_at` passes, so it never reports 96% on a window that already reset.
- 429 backs off, honours `retry-after`, 3 min floor.
- When the endpoint is down, cached data is served up to 30 min old and labelled stale. Past that, nothing.

Costs ~30 tokens per prompt, ~150 past 80%.

## Token

Read from `~/.claude/.credentials.json`, the macOS keychain, or `$QUOTA_AWARE_TOKEN`. Sent only to api.anthropic.com. Never logged, never written to the cache.

## Failure

Fails silent. No token, endpoint down, rate limited, unexpected shape, or 5s timeout all give no output and exit 0.

## Config

`QUOTA_AWARE_TZ` sets the timezone for reset times (IANA name, defaults to system).

`QUOTA_AWARE_TOKEN` overrides credential lookup.

## Notes

The endpoint is beta and undocumented. It can change.

Figures are account-wide, so usage from the web app and other machines is included.

## Tests

```
npm test
```

## License

MIT
