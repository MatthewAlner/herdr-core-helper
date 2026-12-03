# hch version --all

## Intent

After `hc update`, some tabs keep running the previous herdr core build until someone runs `hch update` in them. `hc` has no way to show which terminals run which build: `hc ls` and `hc get` carry no version, and `hc --version` reports only the installed build. `hch version --all` (`-a`) lists every live terminal with the build it runs, grouped by version, so the stale tabs are easy to find.

## Output

One flat table, sorted by version (oldest first, so the terminals needing `hch update` lead), then by where:

```console
$ hch version --all
Version  Status          Terminal  Where                       Agent
0.1.20   run hch update  t12       automattech-build-blog / 1  zsh
0.1.20   run hch update  t18       repos / 1                   zsh
0.1.21   up to date      t1p       herdr-core-helper / 1       claude-code
```

- Plain: aligned columns, no borders.
- `--table` and `--markdown`: the same rows through `render` in `output.ts`.
- `--json`: an array of `{version, status, address, where, agent}`.
- Status uses `hch version`'s wording: `up to date`, `run hch update`, `newer`.

## Approaches

- **Chosen: per-holder lookup.** Read `hc ls --json`, then each terminal's pid from `hc get`, find its herdr core holder process (the shell's parent) and run that executable with `--version`, the way `hch version` does. Each distinct holder is checked once, since most terminals share one.
- **Grouped layouts** (a summary row per version, or a heading per version with its terminals beneath) were considered. The flat sorted table won because it fits every output format unchanged and stays scriptable.
- Running `hch version` once per terminal repeats the same lookups, and `hc` exposes no version field to read instead.

## Naming

It's a flag on `version`, not a separate `versions` command: the question is the same ("what build am I on?") asked of every terminal, `versions` sits one letter from `version` in typing and completion, and `-g` reads as npm's global install. `--all` means more here than in `hc ls --all` (which adds finished terminals); this still lists live terminals only. With `--json`, `version` prints one object and `version --all` an array.

## Scope

- Live terminals only; finished ones are left out.
- With `--all`, runs anywhere, not only inside an hc terminal.
- If one terminal's version can't be read, its row shows `?` for version and status, and the rest still prints.

## Left to the builder

How to share the holder lookup with `version.ts`, and the exact shape of the list call in `hc.ts`. README, help text and zsh completion gain the new flag.
