---
title: Decisions about the markdown command
description: Why the config language, the answers and the parts of the command are the way they are, with the rejected options. Open it before you change one of them, or when code or a message cites a design-ADR.
type: index
---

# Decisions about the markdown command

Code, messages and older documents cite a record here as design-ADR and a number, such as design-ADR 0012. The number
starts the file name. A number that is missing here is in the version history.

<!-- indexes:start -->

- [The config language does not constrain frontmatter key order](0001-no-key-order-constraint.md) - Why the config cannot demand an order of frontmatter keys: what a fixed first key would gain, measured, and why that is not worth it. (type: product-decision)
- [The response envelope is a union on `command`, and the config has one file name](0003-response-envelope-and-config-filename.md) - The shape of every JSON answer, one envelope per command, and why there is exactly one name for the config file, which the command discovers and then resolves. (type: product-decision)
- [The config's top level is one key per Module, and a Module-wide default lives inside its Module](0006-module-sections-and-module-wide-defaults.md) - Where a new config key belongs: one top-level key for each Module, `rules:` for what varies by path, and why a default is replaced and never merged. (type: product-decision)
- [A selector is two literal axes — folders and file names — and carries no glob](0007-selector-is-two-literal-axes.md) - Why a rule names folders and file names literally, without a glob and without recursion, and how that selection works on every file system. (type: product-decision)
- [Audit and Assessment preserve Module-local meaning before Core composes them](0010-module-dimension-in-audit-and-assess.md) - Why the answers of audit and assess keep one block for each Module instead of one merged table or one winning action. (type: product-decision)
- [Claim is what one candidate Rule asks of one path](0011-claim-is-what-a-module-asks-of-a-path.md) - What the word claim means in the code and in the answer of `query`, and which older meaning it replaced. (type: technical-decision)
- [`--each` answers a typed `each` envelope, and each folder carries its own config](0012-each-envelope-and-folder-config.md) - How `--each` runs one config for each subfolder: its answer, its exit codes, when a folder fails, and which alternatives were rejected. (type: product-decision)
- [Tenets for building the markdown command](tenets-for-building-the-markdown-command.md) - Why the config language, the report format and the fixtures are the contract, how a dependency is admitted, and why no Module knows another one. Read it before you add a dependency or a Module. (type: technical-decision)

<!-- indexes:end -->
