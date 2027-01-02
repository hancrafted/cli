<!-- harness:begin -->

# Coding standards

The harness ADRs in `.archgate/adrs/` are the coding standards of this project. Each one is binding. `archgate check` enforces the ADRs that have rules; review checks the rest. Read the ADR that governs the code you change.

- [HADR-001: ADR Content](.archgate/adrs/HADR-001-adr-content.md)
- [HADR-002: ADR Layout and Frontmatter](.archgate/adrs/HADR-002-adr-layout-and-frontmatter.md)
- [HADR-003: ADR Body Shape](.archgate/adrs/HADR-003-adr-body-shape.md)
- [HADR-004: ADR Rules Files](.archgate/adrs/HADR-004-adr-rules-files.md)
- [HADR-005: ADR Symlink for Claude Code Rules](.archgate/adrs/HADR-005-adr-symlink-claude-rules.md)
- [HADR-006: ADR Rule Markers](.archgate/adrs/HADR-006-adr-rule-markers.md)
- [HCODE-001: Lint and Format Toolchain](.archgate/adrs/HCODE-001-lint-and-format-toolchain.md)
- [HCODE-002: No Suppression Directives](.archgate/adrs/HCODE-002-no-suppression-directives.md)
- [HCODE-003: Comments](.archgate/adrs/HCODE-003-comments.md)
- [HCODE-004: Pointer Markers](.archgate/adrs/HCODE-004-pointer-markers.md)
- [HCODE-005: Naming](.archgate/adrs/HCODE-005-naming.md)
- [HCODE-006: Escalated Tech Debt](.archgate/adrs/HCODE-006-escalated-tech-debt.md)
- [HDEP-001: Dependency Admission Bar](.archgate/adrs/HDEP-001-dependency-admission-bar.md)
- [HDEP-002: Version Ranges](.archgate/adrs/HDEP-002-version-ranges.md)
- [HDEP-003: Dependency Graph Base](.archgate/adrs/HDEP-003-dependency-graph-base.md)
- [HTEST-001: Test Determinism](.archgate/adrs/HTEST-001-test-determinism.md)
- [HTEST-002: Test Shape](.archgate/adrs/HTEST-002-test-shape.md)
- [HTEST-003: Test Lanes](.archgate/adrs/HTEST-003-test-lanes.md)

## ADR packs

Installed: core. The core pack is always installed. Optional packs:

- `hmod`: HMOD module structure (Packages by packageFolders, file classifiers)
- `evl`: EVL skill evals (layout, cases, fixtures and graders)

Add one with `hancrafted adr sync --pack hmod`. The choice is recorded in `hancrafted.config.yaml` under `adr.packs`, and every later `hancrafted adr sync` and `hancrafted adr sync --check` keeps the packs that list names. Remove a name from `adr.packs` and sync to drop that pack. `hancrafted init --yes` installs the core pack only. `hancrafted adr packs list` shows every pack and its ADRs.

<!-- harness:end -->
