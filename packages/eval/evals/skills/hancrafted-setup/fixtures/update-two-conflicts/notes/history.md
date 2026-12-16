# What happened here

- `hancrafted init` set this repo up; its commit holds `.hancrafted/manifest.json`.
- After init, someone added `.lintstagedrc.json` by hand: lint-staged failed on Markdown files with no task, so they added `"*.md": []`. The binary has since stopped matching Markdown in the shipped pattern list.
- Someone also edited `.fallowrc.json` by hand to add `ignorePatterns` for `evals/**` and `skills/**` and `ignoreBinaries` for `hancrafted`. The binary now ships both.
