hancrafted init --check
hancrafted init --yes --integrations=archgate,markdown-harness,verify --keep=package.json
git add -A
git commit -m "chore: hancrafted init"
hancrafted update --check
