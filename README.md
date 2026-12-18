# hancrafted

One binary, `hancrafted`, that sets up and checks a TypeScript project's dev harness: `init`, `update`, `verify`, `adr`, `markdown` and `eval`. Read [`AGENTS.md`](AGENTS.md) and [`docs/architecture/sketch.md`](docs/architecture/sketch.md) before you change the code.

## Install

hancrafted ships only as GitHub release assets. There is no npm package.

macOS on Apple silicon, one command:

```sh
curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh
```

A pinned version:

```sh
curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh -s -- 0.3.0
```

The script downloads `hancrafted-darwin-arm64` and its `.sha256` file from the release, refuses to install unless the sums match, and puts the binary at `~/.local/bin/hancrafted`. It never uses `sudo` and never edits a shell profile. When `~/.local/bin` is not on your `PATH`, it prints the line to add.

To check each step yourself, download the binary and its sum with `curl`, so macOS does not quarantine the ad-hoc-signed binary and block it:

```sh
curl -fLO https://github.com/hancrafted/cli/releases/download/v0.3.0/hancrafted-darwin-arm64
curl -fLO https://github.com/hancrafted/cli/releases/download/v0.3.0/hancrafted-darwin-arm64.sha256
shasum -a 256 -c hancrafted-darwin-arm64.sha256
gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli
chmod 755 hancrafted-darwin-arm64
mv hancrafted-darwin-arm64 ~/.local/bin/hancrafted
```

If you downloaded the binary with a browser from the [release page](https://github.com/hancrafted/cli/releases), run `xattr -d com.apple.quarantine hancrafted-darwin-arm64` before you move it.

The Linux x64 binary, `hancrafted-linux-x64`, is for CI. The CI that `hancrafted init` writes downloads it and checks it against its `.sha256` file from the same release before it installs it.

## License

[MIT](LICENSE). The packages under `packages/` carry the same license.
