# Meteora's programs

The local tests load two of Meteora's compiled programs. They aren't stored in this repo. `code/inputs.mjs` downloads them here on the first run and checks each one against the checksum below. `bash run.sh` does this for you, and `node inputs.mjs` in `code/` does only the download.

| File | Program | Downloaded from | sha256 |
|---|---|---|---|
| `dynamic_bonding_curve.so` | Dynamic Bonding Curve, version 0.2.0 | [MeteoraAg/dynamic-bonding-curve-sdk at `5ce6429`](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/tree/5ce6429b889eb87d2d34ef348151bda5f51c9240/packages/dynamic-bonding-curve/tests/fixtures) | `9706cee1961f8a71eab78ef12ae920e0d87eace365a1d12a44748701a90727c2` |
| `damm_v2.so` | DAMM v2 | [MeteoraAg/dynamic-bonding-curve at `4d8f638`](https://github.com/MeteoraAg/dynamic-bonding-curve/tree/4d8f638bca11ddd6e9a84bde3d8077abd4fbc127/tests/fixtures) | `586ed1f98c38db6cc4f3f03382575a2ae82671c0532a29aeddd8aa77c56924c9` |

The programs are Meteora's. Their licences are with the source, at [dynamic-bonding-curve](https://github.com/MeteoraAg/dynamic-bonding-curve/blob/main/license.md) and [damm-v2](https://github.com/MeteoraAg/damm-v2/blob/main/license.md). Gular's MIT licence doesn't cover them.

The programs deployed on devnet and mainnet are different builds from these two, so the local tests don't prove how those behave. The devnet proofs in [RESULTS.md](../RESULTS.md) ran against what was deployed there.

To test against other copies, set `SO_DIR` to a folder that holds both files. Those aren't checked.
