Every repo carries `.hancrafted/manifest.json`, a committed file of hashes that says which text the tool wrote; it never holds content or a timestamp (ARCH-006).
Every later hancrafted binary reads and updates, without a conflict of its own making, every manifest a released binary wrote, and a binary refuses with exit 2 a manifest written by a newer one (ARCH-007).
Update replaces only what the tool wrote and the user left alone; a user edit to a tool file is refused until `--force` or `--keep`, and an edited seed, a removed list entry, an edited skill folder or a JSON value of another type is never taken by a bare `--force` (ARCH-008, ARCH-009, ARCH-010).
A repo made before the manifest, or by an older binary, updates from its init commit and from migrations of known older records, with no manual step (ARCH-011).
Update writes only on a clean git tree and all or nothing, puts the tree back on any failure or signal, and exits 0, 1, 2, 3, 130 or 143 with one meaning each (ARCH-012).
