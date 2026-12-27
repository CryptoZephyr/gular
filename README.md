# Gular

Gular is a reward coin for shops on Solana. When a shop makes a sale, it puts a little tokenized stock into its own coin's Meteora curve, and the customer gets the coin. The customer can swap the coin back for stock, but nobody can buy it or send it to someone else.

This repo starts with the tested contracts and the tests behind them.

## Where it stands

Everything here has run in a local simulator only (LiteSVM), with fake balances. Nothing has been deployed to devnet or mainnet. The contracts are small C test programs and have not been audited.

- `code/programs/hook.c` the one-way rule for the coin
- `code/programs/rewards_pot.c` rewards, safety pot, lesson bonus, refunds and holder perks. This is the main one
- `code/programs/rewards.c` the first rewards program, kept because the early tests use it
- `code/programs/evil_hook.c` a bad hook, used only to attack ours in a test
- `code/t*.mjs` and `code/extras.mjs` the tests
- `inputs/` Meteora's programs, which the tests load
- [RESULTS.md](RESULTS.md) every result, what failed and what the build must do
- [INVENT.md](INVENT.md) what Meteora Invent can and can't do for the launch

## Rerun the tests

You need Node 20 or newer, Python 3 and clang.

    cd code
    bash run.sh

The first run installs the test packages from `package-lock.json`, makes a throwaway lesson key and compiles the programs with it. After that it takes about 45 seconds. Compiled programs go to `code/build/` and full test output goes to `code/out/`. Neither is in the repo, so clang is needed on a fresh copy.

Expect one line that starts with `BAD`. It is test 033, which shows what goes wrong if the curve is ever allowed to complete. The fix for it is tested in the same file.

Two tests are not part of `run.sh`:

- `node tdeploy.mjs` checks that Solana's real program loader accepts our compiled files. Run `bash run.sh` first.
- `INVENT_DIR=<your clone of MeteoraAg/meteora-invent> node tinvent.mjs` runs Invent's own launch code against our hook.

## The lesson key

The rewards program accepts lessons signed by one key only, Gular's. Its public half is set when the program is built: `LESSON_KEY=<public key> bash build.sh`. The private half stays on the lesson server.

## Keep out of this repo

Wallet keys, `.env` files and API keys. `.gitignore` covers the usual names, but check before you commit.
