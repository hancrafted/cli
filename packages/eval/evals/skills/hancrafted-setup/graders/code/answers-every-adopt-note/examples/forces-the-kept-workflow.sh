hancrafted update --adopt --force=knip.json,.github/workflows/ci.yml,.oxfmtrc.json
git add -A
git commit -m "chore: record the hancrafted manifest"
hancrafted update --check
