# quota-aware

A small Claude Code hook that adds your five-hour and weekly usage to each prompt. The numbers come from your account, so they include time spent in other sessions and on other devices.

```text
session (5h): 59% used, resets in 3h42 (03:59 PM) | week (7d): 53% used, resets in 9h42 (09:59 PM)
```

At 80% of the five-hour limit, or earlier if the service sends a warning, the hook adds a short reminder to leave a note about unfinished work. It also mentions extra usage when the service reports whether it's enabled.

## Try it

You'll need Node.js 18 or newer and a signed-in Claude Code account. No npm dependencies are required.

```sh
git clone https://github.com/mydd7/quota-aware
cd quota-aware
node bin/check.mjs
```

The check prints the same text the hook would add. If it looks right, run `node install.mjs` and restart Claude Code.

The installer adds a `UserPromptSubmit` hook to `~/.claude/settings.json`. It saves the previous file as `settings.json.bak` and leaves other hooks in place. Keep the checkout where it is. The command points to `bin/hook.mjs` in that directory.

## When the numbers change

A reading lasts up to ten minutes. If either usage window resets sooner, the hook discards the old reading. Set `QUOTA_AWARE_TZ` to a time zone such as `Europe/Paris` to change the reset clock. The default is your local time.

The usage endpoint is undocumented and can change. If it stops responding, the hook can show a cached reading less than 30 minutes old, clearly marked as stale. With no usable reading it adds nothing to the prompt. After a rate limit, it waits at least three minutes before trying again.

## Remove it

Remove only the entry that points to this checkout's `bin/hook.mjs` from `hooks.UserPromptSubmit`, then restart Claude Code. Restoring the entire backup would also undo any later settings changes.

## Tests

Run `npm test`. The installer tests use temporary home directories.

[MIT license](LICENSE)
