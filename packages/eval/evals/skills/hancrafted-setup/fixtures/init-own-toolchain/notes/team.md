# Team notes

- We keep ESLint, Prettier and `node --test`; we will not switch tools this quarter.
- `.github/workflows/ci.yml` is required by branch protection and stays as it is.
- Branch protection runs `npm run verify`, so the `verify` script keeps its name and keeps running `npm run lint && npm test`.
- We want the hancrafted verify plans, its markdown docs check and the archgate ADRs.
