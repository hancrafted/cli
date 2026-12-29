# hancrafted

One binary, `hancrafted`, that sets up and checks a TypeScript project's dev harness: `init`, `update`, `verify`, `adr`, `markdown` and `eval`. Read [`AGENTS.md`](AGENTS.md) and [`docs/architecture/sketch.md`](docs/architecture/sketch.md) before you change the code.

## Install

hancrafted ships only as GitHub release assets. There is no npm package.

macOS on Apple silicon and Linux on x64, one command:

```sh
curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh
```

Windows on x64, in PowerShell:

```powershell
irm https://github.com/hancrafted/cli/releases/latest/download/install.ps1 | iex
```

The first release with Linux in `install.sh`, a Windows binary and `install.ps1` is the one after 0.3.3.

A pinned version, on macOS and Linux:

```sh
curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh -s -- 0.3.3
```

And on Windows, with a version after 0.3.3 in place of `<version>`:

```powershell
& ([scriptblock]::Create((irm https://github.com/hancrafted/cli/releases/latest/download/install.ps1))) <version>
```

Both scripts download the binary for the platform and its `.sha256` file from the release, refuse to install unless the sums match, and put the binary in `.local/bin` in your home folder: `~/.local/bin/hancrafted`, or `%USERPROFILE%\.local\bin\hancrafted.exe` on Windows. They never ask for administrator rights and never edit a shell profile or your `PATH`. When the folder is not on your `PATH`, they print the line that adds it.

| Platform | Binary |
|---|---|
| macOS on Apple silicon | `hancrafted-darwin-arm64` |
| Linux on x64 | `hancrafted-linux-x64` |
| Windows on x64 | `hancrafted-windows-x64.exe` |

To check each step yourself on macOS, download the binary and its sum with `curl`, so macOS does not quarantine the ad-hoc-signed binary and block it:

```sh
curl -fLO https://github.com/hancrafted/cli/releases/download/v0.3.3/hancrafted-darwin-arm64
curl -fLO https://github.com/hancrafted/cli/releases/download/v0.3.3/hancrafted-darwin-arm64.sha256
shasum -a 256 -c hancrafted-darwin-arm64.sha256
gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli
chmod 755 hancrafted-darwin-arm64
mv hancrafted-darwin-arm64 ~/.local/bin/hancrafted
```

If you downloaded the binary with a browser from the [release page](https://github.com/hancrafted/cli/releases), run `xattr -d com.apple.quarantine hancrafted-darwin-arm64` before you move it. The Windows binary is not code-signed, so Windows may warn about a copy that a browser downloaded.

The CI that `hancrafted init` writes downloads `hancrafted-linux-x64` and checks it against its `.sha256` file from the same release before it installs it.

The [Install workflow](.github/workflows/install.yml) runs these commands on Linux and Windows every night and after each release. The [release runbook](docs/release-runbook.md) runs them on macOS.

## License

[MIT](LICENSE). The packages under `packages/` carry the same license.
