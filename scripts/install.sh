#!/bin/sh
set -eu

main() {
  base="${HANCRAFTED_RELEASE_BASE:-https://github.com/hancrafted/cli/releases}"

  fail() {
    printf 'hancrafted install: %s\n' "$1" >&2
    exit 1
  }

  system=$(uname -s)
  machine=$(uname -m)
  case "$system $machine" in
    "Darwin arm64") asset="hancrafted-darwin-arm64" ;;
    "Linux x86_64") asset="hancrafted-linux-x64" ;;
    MINGW*|MSYS*|CYGWIN*)
      fail "on Windows, run the PowerShell installer instead: irm $base/latest/download/install.ps1 | iex. Nothing was installed."
      ;;
    *)
      fail "this installer ships hancrafted for macOS on Apple silicon (Darwin arm64) and Linux on x64 (Linux x86_64), and this machine is $system $machine. Nothing was installed."
      ;;
  esac

  [ -n "${HOME:-}" ] || fail "HOME is not set."

  if [ "$#" -ge 1 ]; then
    version="${1#v}"
    case "$version" in
      *[!0-9A-Za-z.-]*)
        fail "the version \"$1\" is not a semantic version such as 1.2.3 or v1.2.3-rc.1. Nothing was installed."
        ;;
    esac
    if ! printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.]+)?$'; then
      fail "the version \"$1\" is not a semantic version such as 1.2.3 or v1.2.3-rc.1. Nothing was installed."
    fi
    prefix="$base/download/v$version"
  else
    prefix="$base/latest/download"
  fi

  bindir="$HOME/.local/bin"
  if [ -d "$bindir/hancrafted" ]; then
    fail "$bindir/hancrafted is a directory. Move it away and run the installer again. Nothing was installed."
  fi

  workdir=$(mktemp -d)
  staged=""
  cleanup() {
    [ -z "$staged" ] || rm -f "$staged"
    rm -rf "$workdir"
  }
  trap cleanup EXIT
  trap 'exit 1' HUP INT TERM

  curl -fsSL --proto-redir '=https' "$prefix/$asset" -o "$workdir/$asset" || fail "could not download $prefix/$asset. Nothing was installed."
  curl -fsSL --proto-redir '=https' "$prefix/$asset.sha256" -o "$workdir/$asset.sha256" || fail "could not download $prefix/$asset.sha256. Nothing was installed."

  expected=""
  read -r expected _ < "$workdir/$asset.sha256" || true
  expected=$(printf '%s' "$expected" | tr 'A-F' 'a-f')
  if ! printf '%s\n' "$expected" | grep -Eq '^[0-9a-f]{64}$'; then
    fail "$asset.sha256 does not start with a sha256 sum. Nothing was installed."
  fi

  if command -v shasum >/dev/null 2>&1; then
    actual=$(shasum -a 256 "$workdir/$asset" | cut -d ' ' -f 1)
  elif command -v sha256sum >/dev/null 2>&1; then
    actual=$(sha256sum "$workdir/$asset" | cut -d ' ' -f 1)
  else
    fail "neither shasum nor sha256sum is available to check the download. Nothing was installed."
  fi

  if [ "$actual" != "$expected" ]; then
    hint=""
    if [ "$#" -eq 0 ]; then
      hint=" No version was given, so a new release may have been published between the two downloads: run the installer again, or pass a version."
    fi
    fail "sha256 mismatch for $asset: the release publishes $expected and the download is $actual. The download is corrupted or replaced, so nothing was installed.$hint"
  fi

  mkdir -p "$bindir"
  staged="$bindir/.hancrafted.$$"
  cp "$workdir/$asset" "$staged" || fail "could not write to $bindir."
  chmod 755 "$staged"
  mv -f "$staged" "$bindir/hancrafted"

  installed=$("$bindir/hancrafted" --version) || fail "installed $bindir/hancrafted, but it did not run."
  printf 'installed hancrafted %s at %s\n' "$installed" "$bindir/hancrafted"

  case ":${PATH:-}:" in
    *":$bindir:"*) ;;
    *)
      printf '\n%s is not on your PATH. Add this line to your shell profile:\n\n' "$bindir"
      printf '%s\n' "export PATH=\"\$HOME/.local/bin:\$PATH\""
      ;;
  esac
}

main "$@"
