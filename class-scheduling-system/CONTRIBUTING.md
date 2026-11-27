# Contributing

## Branches

- `main` always runs. Nobody commits to it directly.
- Create a branch for each task, named `type/short-description`:
  - `feature/room-management`, `fix/conflict-message`, `docs/deliverable-12`
- Keep branches small and short-lived.

## Commits

Write the subject in the imperative, under 72 characters, with a type prefix:

```
feat: add room delete endpoint
fix: stop generator reusing a locked slot
docs: update architecture diagram
refactor: split conflict checks into one function
```

Commit often. One logical change per commit.

## Pull requests

1. Push your branch and open a pull request into `main`.
2. Describe what changed and how you tested it.
3. At least one other member reviews and approves.
4. Squash and merge, then delete the branch.

## Daily routine

```bash
git switch main
git pull                      # get the latest
git switch -c feature/my-task # start work
# ...edit, then...
git add -A
git commit -m "feat: describe the change"
git push -u origin feature/my-task
```

## Rules

- Never commit passwords, tokens, or `.env` files.
- Pull before you push. Resolve conflicts locally, then re-test.
- Do not rewrite shared history (`git push --force` on `main` is not allowed).
