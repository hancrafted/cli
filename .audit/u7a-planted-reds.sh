#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u7a-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

RELEASE="npx vitest run --project init packages/init/src/integrations/release-workflow.test.ts"
PINS="npx vitest run --project init packages/init/src/integrations/action-pins.test.ts"
INSTALL="npx vitest run --project tooling scripts/install.test.ts"
ADOPTER="npx vitest run --project init packages/init/src/integrations/ci-binary.test.ts"
VERSION="npx vitest run --project cli packages/cli/src/lib/version.test.ts"
UPDATE="node packages/cli/src/main.ts update --check"
W=.github/workflows/release.yml
I=scripts/install.sh
S=packages/init/src/integrations/github-ci-steps.pure.ts

R1="U7a a tag that does not name HANCRAFTED_VERSION never releases"
R2="U7a only publish holds write access"
R3="U7a every action in release.yml is pinned by commit SHA from the table"
R4="U7a the release is a draft and the tag must exist"
R5="U7a publish waits for both builds, and builds wait for verify"
R6="U7a each binary runs against the tag's version before it ships"
R7="U7a each shipped binary has its sha256 file, checked again in publish"
R8="U7a the five assets are released and the three attested"
R9="U7a the darwin binary is built on macOS arm64, and the gate runs"
R10="U7a the trigger is a v* tag and a release run is never cancelled"
R11="U7a install.sh installs only after the sum matches"
R12="U7a install.sh refuses any machine that is not Darwin arm64"
R13="U7a install.sh prints the PATH line when HOME/.local/bin is not on PATH, and only then"
R14="U7a install.sh validates the version and takes latest only without one"
R15="U7a the adopter install step verifies the release-hosted sum before it writes"
R17="U7a only a commit on main is released"
R18="U7a no release job restores or saves a cache"
R19="U7a publish runs no project code and uses three actions"
R20="U7a no checkout keeps its credentials"
R21="U7a install.sh runs nothing unless its last line arrives"
R22="U7a install.sh refuses a version with a character outside [0-9A-Za-z.-]"
R23="U7a install.sh removes its temp folder and its staged file on every exit"
R24="U7a install.sh needs HOME and refuses a directory at the install path"
R25="U7a both curl calls refuse a redirect away from https"
R26="U7a a latest-mode mismatch names the benign cause"
R27="U7a the adopter install step explains a missing asset and a missing sum separately"
R28="U7a release.yml carries no comment line"
R16="U7a the version is 0.3.0 in the binary and in harness.config.json"

plantswap "$R1" "no tag check" "$RELEASE" "$W" 'if [ "$TAG" != "v$version" ]; then' 'if false; then'
plantswap "$R1" "the tag is interpolated into run instead of read from env" "$RELEASE" "$W" 'if [ "$TAG" != "v$version" ]; then' 'if [ "${{ github.ref_name }}" != "v$version" ]; then'
plantswap "$R1" "the verify job skips the gate" "$RELEASE" "$W" 'run: npm run gate' 'run: echo skipped'

plantswap "$R2" "verify job holds contents write" "$RELEASE" "$W" $'name: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: read' $'name: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: write'
plantswap "$R2" "build-linux job holds contents write" "$RELEASE" "$W" $'needs: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: read' $'needs: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: write'
plantswap "$R2" "build-darwin job holds contents write" "$RELEASE" "$W" $'needs: verify\n    runs-on: macos-latest\n    timeout-minutes: 30\n    permissions:\n      contents: read' $'needs: verify\n    runs-on: macos-latest\n    timeout-minutes: 30\n    permissions:\n      contents: write'
plantswap "$R2" "the workflow grants contents write at the top" "$RELEASE" "$W" 'permissions: {}' $'permissions:\n  contents: write'
plantswap "$R2" "publish loses its attestations permission" "$RELEASE" "$W" $'      id-token: write\n      attestations: write' '      id-token: write'

plantswap "$R3" "the attest action is pinned by tag (workflow test)" "$RELEASE" "$W" 'actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8 # v4.2.2' 'actions/attest-build-provenance@v4.2.2'
plantswap "$R3" "the attest action is pinned by tag (pin table test)" "$PINS" "$W" 'actions/attest-build-provenance@4d101475d8b20a2381f78447822ac1eab6504dd8 # v4.2.2' 'actions/attest-build-provenance@v4.2.2'
plantswap "$R3" "the download action is pinned by tag" "$PINS" "$W" 'actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2' 'actions/download-artifact@v8'
plantswap "$R3" "the publish checkout is pinned by tag" "$PINS" "$W" $'- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n      - name: Download both builds' $'- uses: actions/checkout@v7\n        with:\n          persist-credentials: false\n      - name: Download both builds'
plantswap "$R3" "the pin table drifts from the workflow" "$PINS" "packages/init/src/integrations/action-pins.pure.ts" "commit: '4d101475d8b20a2381f78447822ac1eab6504dd8'" "commit: '4d101475d8b20a2381f78447822ac1eab6504dd9'"
plantswap "$R3" "the pin table drifts from the workflow (workflow test)" "$RELEASE" "packages/init/src/integrations/action-pins.pure.ts" "version: 'v4.2.2'" "version: 'v4.2.1'"
plantswap "$R3" "publish keeps the checkout credentials" "$RELEASE" "$W" $'        with:\n          persist-credentials: false\n      - name: Download both builds' $'      - name: Download both builds'

plantswap "$R4" "the release is not a draft" "$RELEASE" "$W" '--draft --verify-tag' '--verify-tag'
plantswap "$R4" "the release does not verify the tag" "$RELEASE" "$W" '--draft --verify-tag' '--draft'

plantswap "$R5" "publish waits for the linux build only" "$RELEASE" "$W" 'needs: [build-linux, build-darwin]' 'needs: [build-linux]'
plantswap "$R5" "build-darwin does not wait for verify" "$RELEASE" "$W" $'needs: verify\n    runs-on: macos-latest' 'runs-on: macos-latest'
plantswap "$R5" "build-linux does not wait for verify" "$RELEASE" "$W" $'needs: verify\n    runs-on: ubuntu-latest' 'runs-on: ubuntu-latest'

plantswap "$R6" "build-linux does not run its binary" "$RELEASE" "$W" 'actual=$(dist/hancrafted-linux-x64 --version)' 'actual=${TAG#v}'
plantswap "$R6" "build-darwin does not run its binary" "$RELEASE" "$W" 'actual=$(dist/hancrafted-darwin-arm64 --version)' 'actual=${TAG#v}'
plantswap "$R6" "build-linux ships a binary of another version" "$RELEASE" "$W" $'if [ "$actual" != "${TAG#v}" ]; then\n            echo "::error::dist/hancrafted-linux-x64' $'if false; then\n            echo "::error::dist/hancrafted-linux-x64'
plantswap "$R6" "build-darwin ships a binary of another version" "$RELEASE" "$W" $'if [ "$actual" != "${TAG#v}" ]; then\n            echo "::error::dist/hancrafted-darwin-arm64' $'if false; then\n            echo "::error::dist/hancrafted-darwin-arm64'

plantswap "$R7" "build-linux writes no sum" "$RELEASE" "$W" 'shasum -a 256 hancrafted-linux-x64 > hancrafted-linux-x64.sha256' ': > hancrafted-linux-x64.sha256'
plantswap "$R7" "build-darwin writes no sum" "$RELEASE" "$W" 'shasum -a 256 hancrafted-darwin-arm64 > hancrafted-darwin-arm64.sha256' ': > hancrafted-darwin-arm64.sha256'
plantswap "$R7" "publish does not check the linux sum" "$RELEASE" "$W" $'          shasum -a 256 -c hancrafted-linux-x64.sha256\n' ''
plantswap "$R7" "publish does not check the darwin sum" "$RELEASE" "$W" $'          shasum -a 256 -c hancrafted-darwin-arm64.sha256\n' ''

plantswap "$R8" "install.sh is not attested" "$RELEASE" "$W" $'            scripts/install.sh\n      - name: Create the draft release' '      - name: Create the draft release'
plantswap "$R8" "install.sh is not released" "$RELEASE" "$W" $'dist/hancrafted-linux-x64.sha256 \\\n            scripts/install.sh' 'dist/hancrafted-linux-x64.sha256'
plantswap "$R8" "the darwin binary is not attested" "$RELEASE" "$W" $'            dist/hancrafted-darwin-arm64\n            dist/hancrafted-linux-x64\n            scripts/install.sh' $'            dist/hancrafted-linux-x64\n            scripts/install.sh'

plantswap "$R9" "the darwin binary is built on a linux runner" "$RELEASE" "$W" 'runs-on: macos-latest' 'runs-on: ubuntu-latest'
plantswap "$R9" "the darwin runner is not checked" "$RELEASE" "$W" 'if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then' 'if false; then'
plantswap "$R9" "the darwin runner check ignores the architecture" "$RELEASE" "$W" ' || [ "$(uname -m)" != "arm64" ]; then' '; then'

plantswap "$R10" "any tag triggers the release" "$RELEASE" "$W" "tags: ['v*']" "tags: ['*']"
plantswap "$R10" "a newer tag cancels a release run" "$RELEASE" "$W" 'cancel-in-progress: false' 'cancel-in-progress: true'

plantswap "$R11" "the sum is never compared" "$INSTALL" "$I" 'if [ "$actual" != "$expected" ]; then' 'if false; then'
plantswap "$R11" "the binary is copied in before the sum is compared" "$INSTALL" "$I" $'  if [ "$actual" != "$expected" ]; then\n    hint=""' $'  if [ "$actual" != "$expected" ]; then\n    mkdir -p "$HOME/.local/bin"; cp "$workdir/$asset" "$HOME/.local/bin/hancrafted"\n    hint=""'
plantswap "$R11" "the installed file is never made executable" "$INSTALL" "$I" 'chmod 755 "$staged"' ':'

plantswap "$R12" "any platform is accepted" "$INSTALL" "$I" 'if [ "$system" != "Darwin" ] || [ "$machine" != "arm64" ]; then' 'if false; then'
plantswap "$R12" "the architecture is not checked" "$INSTALL" "$I" ' || [ "$machine" != "arm64" ]; then' '; then'
plantswap "$R12" "the operating system is not checked" "$INSTALL" "$I" 'if [ "$system" != "Darwin" ] || ' 'if '

plantswap "$R13" "the PATH line is never printed" "$INSTALL" "$I" $'    *)\n      printf' $'    *":never:"*)\n      printf'
plantswap "$R13" "the PATH line is always printed" "$INSTALL" "$I" 'case ":${PATH:-}:" in' 'case "always" in'

plantswap "$R14" "the version check is inverted" "$INSTALL" "$I" "if ! printf '%s\\n' \"\$version\" | grep -Eq" "if printf '%s\\n' \"\$version\" | grep -Eq"
plantswap "$R14" "the default is not the latest release" "$INSTALL" "$I" 'prefix="$base/latest/download"' 'prefix="$base/download/vlatest"'

plantswap "$R15" "the adopter step never compares the sum" "$ADOPTER" "$S" "\`      if (actual !== published) throw" "\`      if (false) throw"
plantswap "$R15" "the adopter step writes the binary before it verifies" "$ADOPTER" "$S" "  \"      const actual = createHash('sha256').update(bytes).digest('hex');\"," $'  \'      fs.writeFileSync(binary, bytes);\',\n  "      const actual = createHash(\'sha256\').update(bytes).digest(\'hex\');",'
plantswap "$R15" "the adopter step compares a sum it did not fetch" "$ADOPTER" "$S" $'const published = (await fetchAsset(url + \'.sha256\', (status) => ${MISSING_SUM})).toString(\'utf8\').trim().split(/\\\\s+/)[0].toLowerCase();' "const published = createHash('sha256').update(bytes).digest('hex');"
plantswap "$R15" "the adopter step is case sensitive about the sum" "$ADOPTER" "$S" '[0].toLowerCase();' '[0];'

plantswap "$R16" "the version is left at 0.2.0 in the binary" "$VERSION" "packages/cli/src/lib/version.pure.ts" "'0.3.0'" "'0.2.0'"
plantswap "$R16" "hancraftedVersion is left at 0.2.0 in harness.config.json" "$VERSION" "harness.config.json" '"hancraftedVersion": "0.3.0"' '"hancraftedVersion": "0.2.0"'
plantswap "$R16" "hancraftedVersion is left at 0.2.0 in harness.config.json (update check)" "$UPDATE" "harness.config.json" '"hancraftedVersion": "0.3.0"' '"hancraftedVersion": "0.2.0"'

plantswap "$R17" "the main ancestry check never fails" "$RELEASE" "$W" 'if ! git merge-base --is-ancestor "$GITHUB_SHA" origin/main; then' 'if false; then'
plantswap "$R17" "the ancestry check tests the wrong ref" "$RELEASE" "$W" '"$GITHUB_SHA" origin/main; then' '"$GITHUB_SHA" HEAD; then'

plantswap "$R18" "verify caches npm in setup-node" "$RELEASE" "$W" $'node-version-file: .nvmrc\n          package-manager-cache: false\n      - name: Check the tagged commit is on main' $'node-version-file: .nvmrc\n          package-manager-cache: false\n          cache: npm\n      - name: Check the tagged commit is on main'
plantswap "$R18" "verify leaves the bun cache on" "$RELEASE" "$W" $'no-cache: true\n      - name: Run the gate' $'no-cache: false\n      - name: Run the gate'
plantswap "$R18" "build-linux leaves the bun cache on" "$RELEASE" "$W" $'          no-cache: true\n      - name: Build the linux-x64 binary' $'      - name: Build the linux-x64 binary'
plantswap "$R18" "verify restores a cache action" "$RELEASE" "$W" $'      - name: Run the gate' $'      - uses: actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830 # v4.3.0\n        with:\n          path: node_modules\n          key: modules\n      - name: Run the gate'

plantswap "$R19" "publish installs dependencies with npm ci" "$RELEASE" "$W" $'      - name: Check each downloaded sum' $'      - run: npm ci\n      - name: Check each downloaded sum'
plantswap "$R19" "publish runs a node command" "$RELEASE" "$W" $'          cd dist\n          shasum -a 256 -c hancrafted-linux-x64.sha256' $'          cd dist\n          node -e 0\n          shasum -a 256 -c hancrafted-linux-x64.sha256'
plantswap "$R19" "publish sets up node" "$RELEASE" "$W" $'      - name: Check each downloaded sum' $'      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n      - name: Check each downloaded sum'

plantswap "$R20" "verify keeps its checkout credentials" "$RELEASE" "$W" $'persist-credentials: false\n      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n        with:\n          node-version-file: .nvmrc\n          package-manager-cache: false\n      - name: Check the tagged commit is on main' $'persist-credentials: true\n      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n        with:\n          node-version-file: .nvmrc\n          package-manager-cache: false\n      - name: Check the tagged commit is on main'
plantswap "$R20" "build-linux keeps its checkout credentials" "$RELEASE" "$W" $'needs: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          fetch-depth: 0\n          persist-credentials: false' $'needs: verify\n    runs-on: ubuntu-latest\n    timeout-minutes: 30\n    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          fetch-depth: 0\n          persist-credentials: true'

plant "$R21" "the install.sh body runs at top level" "$INSTALL" $'swap scripts/install.sh \'main() {\n\' "" && swap scripts/install.sh \'}\n\nmain "$@"\n\' ""'

plantswap "$R22" "the character check is removed" "$INSTALL" "$I" '*[!0-9A-Za-z.-]*)' '*"never"*)'

plantswap "$R23" "the temp folder trap is removed" "$INSTALL" "$I" 'trap cleanup EXIT' ':'
plantswap "$R23" "the staged file is not removed on exit" "$INSTALL" "$I" '[ -z "$staged" ] || rm -f "$staged"' ':'

plantswap "$R24" "the HOME check is removed" "$INSTALL" "$I" '[ -n "${HOME:-}" ] || fail "HOME is not set."' ':'
plantswap "$R24" "the directory check is removed" "$INSTALL" "$I" 'if [ -d "$bindir/hancrafted" ]; then' 'if false; then'

plantswap "$R25" "the binary download follows any redirect" "$INSTALL" "$I" $'--proto-redir \'=https\' "$prefix/$asset" -o' '"$prefix/$asset" -o'
plantswap "$R25" "the sum download follows any redirect" "$INSTALL" "$I" $'--proto-redir \'=https\' "$prefix/$asset.sha256" -o' '"$prefix/$asset.sha256" -o'

plantswap "$R26" "the latest-mode hint is never printed" "$INSTALL" "$I" 'if [ "$#" -eq 0 ]; then' 'if false; then'

plantswap "$R27" "the missing sum message advises HANCRAFTED_BINARY" "$ADOPTER" "$S" 'Do not bypass the check. Set hancraftedVersion' 'Set HANCRAFTED_BINARY to a file you built, or set hancraftedVersion'
plantswap "$R27" "the missing binary message names the internal unit" "$ADOPTER" "$S" 'hancraftedVersion in harness.config.json must name a published hancrafted release, or set ciBinary to build the binary from source.' 'The hancrafted release pipeline (U7) publishes the asset; until a release exists, set HANCRAFTED_BINARY.'

plantswap "$R28" "a comment line is added to release.yml" "$RELEASE" "$W" $'name: Release\n\non:' $'name: Release\n\n# a tag releases\non:'

R29="U7a verify fetches the full history, so origin/main exists for the main check"
R30="U7a no release job restores the setup-node package manager cache"
R31="U7a the generated install step tells an outage or rate limit from a missing release"
plantswap "$R29" "verify checks out one commit only" "$RELEASE" "$W" $'          fetch-depth: 0\n          persist-credentials: false\n      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n        with:\n          node-version-file: .nvmrc\n          package-manager-cache: false\n      - name: Check the tagged commit is on main' $'          persist-credentials: false\n      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\n        with:\n          node-version-file: .nvmrc\n          package-manager-cache: false\n      - name: Check the tagged commit is on main'
plantswap "$R30" "verify restores the package manager cache" "$RELEASE" "$W" $'          package-manager-cache: false\n      - name: Check the tagged commit is on main' $'          package-manager-cache: true\n      - name: Check the tagged commit is on main'
plantswap "$R30" "verify drops the cache switch, so setup-node's default turns it on" "$RELEASE" "$W" $'          package-manager-cache: false\n      - name: Check the tagged commit is on main' $'      - name: Check the tagged commit is on main'
plantswap "$R31" "a 5xx or 429 is reported as a missing release" "$ADOPTER" "$S" '      if (response.status === 429 || response.status >= 500) throw new Error(${UNAVAILABLE});' '      if (false) throw new Error(${UNAVAILABLE});'
plantswap "$R31" "only a 5xx is told apart, a 429 reads as a missing release" "$ADOPTER" "$S" 'response.status === 429 || response.status >= 500' 'response.status >= 500'
