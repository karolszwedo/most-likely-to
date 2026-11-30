# pr-review

A code reviewer for this repo's pull requests (10xDevs M5L2): a diff in, a review as JSON out (six scores 1–10, the
Hard Rules the change touches, a pass/fail verdict, a short summary in Polish). The verdict is a suggestion; the owner
merges.

```bash
cd tools/pr-review
npm install
gh pr diff 10 | npm run review          # a PR
npm run review -- data/sample-diff.md   # the sample diff, which breaks the anonymity rule on purpose
npm run typecheck
```

- It runs the Claude Agent SDK on the login of the local Claude Code (no API key) with no tools and no settings from
  disk (`settingSources: []`, no auto-memory). It reads only the diff, `AGENTS.md` and `context/domain/glossary.md`.
- It leaves out `context/` and `package-lock.json` from the diff. In CI a PR that changes only those files gets no run
  at all (`paths-ignore` in `.github/workflows/ai-review.yml`; change it together with `SKIPPED_PATHS`).
- Each run prints its cost to stderr (an SDK estimate) and appends it to `runs.jsonl` (not in git). A run stops at
  0.50 USD.
- It has its own dependencies, so the root lint and `astro check` skip `tools/`.

## In CI (M5L3)

`.github/workflows/ai-review.yml` runs it on every pull request to `main` (opened, each push, reopened) and when the
label `ai-cr:review` is added. It passes the PR's title and description (`PR_TITLE`, `PR_BODY`), posts one comment
rendered by `src/comment.ts` and updates it on later runs, sets `ai-cr:passed` or `ai-cr:failed` and turns red on
`fail`. The check is not required: the owner merges.

It signs in with the owner's subscription through the repository secret `CLAUDE_CODE_OAUTH_TOKEN`, made with
`claude setup-token` in a terminal of its own (the token must not land in an agent's session). Runs count against the
same usage limits as the owner's Claude Code sessions.
