# Gular

Gular is a reward coin for shops on Solana. When a shop makes a sale, it puts a little tokenized stock into its own coin's Meteora curve, and the customer gets the coin. The customer can swap the coin back for stock, but nobody can buy it or send it to someone else.

This repo starts with the tested contracts and the tests behind them.

## Where it stands

The tests run in a local simulator (LiteSVM), with fake balances. The two programs are also on Solana devnet, where the seven proofs passed on Dec 27, 2026. The links are at the end of [RESULTS.md](RESULTS.md). Nothing is on mainnet. The contracts are small C test programs and have not been audited.

- `code/programs/hook.c` the one-way rule for the coin
- `code/programs/rewards_pot.c` rewards, safety pot, lesson bonus, refunds and holder perks. This is the main one
- `code/programs/rewards.c` the first rewards program, kept because the early tests use it
- `code/programs/evil_hook.c` a bad hook, used only to attack ours in a test
- `code/t*.mjs` and `code/extras.mjs` the tests
- `code/devnet.mjs` deploys to devnet and runs the seven proofs. `code/devnet-local.mjs` lets it rehearse on the simulator
- `code/demo.mjs` sets up the demo shops on devnet
- `app/` the site (Next.js). [app/DESIGN.md](app/DESIGN.md) is its design system
- `inputs/` Meteora's programs, which the tests load
- [RESULTS.md](RESULTS.md) every result, what failed and what the build must do
- [INVENT.md](INVENT.md) what Meteora Invent can and can't do for the launch

## Tests

Every spike runs in the local simulator with fake balances. Nothing touches devnet or mainnet. You need Node 20 or newer, Python 3 and clang. To run them all:

    cd code
    bash run.sh

The first run installs the test packages from `package-lock.json` and makes a throwaway lesson key, and each run compiles the programs with that key. Compiled programs go to `code/build/` and full output goes to `code/out/`. Neither is in the repo, so clang is needed on a fresh copy. The last line counts what passed and what failed.

### What each spike proves

Spikes 028 to 034 use the first rewards program, `rewards.c`, which has no safety pot. From 035 on they use `rewards_pot.c`, the one the site runs on. 029 runs against both. A file ending in `b` is the random or cheating-shop half of the same spike.

| Spike | What it proves |
|---|---|
| 028 | A shop can put stock into a one-way curve so the coin goes straight to the customer, and the customer can swap it back. It fits Solana's limits on call depth and compute |
| 029 | Outsiders can't buy the coin and customers can't send it to anyone. Fake accounts, fake signers and rewrites of the rule are refused, and customers can still sell afterwards |
| 030 | How much a shop gains by rewarding itself when there's no safety pot. At a 1.25x ramp it's 2.4% to 10.5% of customer rewards, which is why the pot exists |
| 031 | What the last customer gets if everyone leaves and there's no pot. About 80% at 1.25x and 50% at 2x, with no sale stuck |
| 032 | Once their upgrade keys are thrown away, neither program can be upgraded or closed, and rewards and sales still work. The devnet programs still have their keys |
| 033 | What breaks if the curve is allowed to complete, and the curve shape that stops it. Has the one expected failure, explained below |
| 034 | A stock built like real tokenized stocks works with the coin after launch, through a split. If the issuer pauses it, nobody can swap back until it's unpaused. Opening a curve on such a stock isn't tested |
| 035 | With the safety pot, every customer gets back at least the stock put in for them, in whatever order people leave |
| 036, 036b | Fake records, fake pots and a shop taking more than the spare are refused. A cheating shop never profits |
| 037 | The pot's promise holds through a dividend, splits and a paused stock |
| 038, 038b | At checkout the payment, reward and lesson bonus land in one transaction or not at all. A shop buying from itself for bonuses loses money. It also records the gap that a refund leaves open |
| 039, 039b | The refund rule closes that gap. The reward waits until the return window ends, and the shop gets the stock back only by paying the customer back |
| 040, 040b | Only real holders get the holder price, and random shops with perks never leave the pot short |
| 041 | A checkout only the buyer signs, which buys the stock through a pool in the same transaction. It's a local test and isn't live. The deployed program and the site don't have it |

`extras.mjs` also runs. It tries a patient cheating shop and checks which kinds of stock token Meteora accepts.

### The one expected failure

A full run ends with one failed check, a single line starting with `BAD`, in spike 033:

    BAD  033 1.25x, everyone leaves after migration, worst order

The first half of 033 lets the curve complete on purpose. Meteora then removes our hook, so the coin can be bought and sent freely, and the liquidity moves to a DAMM v2 pool. If everyone leaves after that, the last one out gets 22.5% back, under the 75% the check asks for. It stays as a failure to show why the curve must never complete. The second half of 033 tests the fix, a long flat stretch after the ramp so the curve can't realistically fill. That part passes, and the site launches coins with that shape.

### Two tests outside `run.sh`

- `node tdeploy.mjs` checks that Solana's real program loader accepts our compiled files. Run `bash run.sh` first.
- `INVENT_DIR=<your clone of MeteoraAg/meteora-invent> node tinvent.mjs` runs Invent's own launch code against our hook.

## Run on devnet

`devnet.mjs` deploys both programs, launches a coin and runs seven proofs, printing a transaction link for each. It stops if the network isn't devnet. You need the same tools as for the tests.

    cd code
    npm ci
    node devnet.mjs --local    # rehearsal on the simulator, nothing leaves your machine
    node devnet.mjs            # devnet

If there's no wallet at `~/.config/gular-devnet/wallet.json`, the first devnet run makes one. It needs at least 0.6 devnet SOL to start, and prints the address to fund if there isn't enough. Get SOL from https://faucet.solana.com and run it again. A full run cost about 0.28 SOL in a rehearsal priced at devnet's rent on Dec 27, 2026.

Keep that wallet file and never share it, because the programs' upgrade key and the lesson key are both worked out from it. If a run stops halfway, run it again and it picks up where it stopped. `--new-coin` launches another coin on the same programs. `RPC_URL` sets another devnet node and `GULAR_KEYS` another wallet folder. The links are saved to `code/out/proofs-devnet.md`.

## The site

Gular is a launchpad. The home page says so and shows the launch board, every coin on the program and the stock behind it, read from Solana. Launch is a form where a shop picks the stock, names its coin and sets the reward, return window and holder price. Shop is the demo shops, where you pay test USDC and get the coin. My coins is where a waiting coin arrives and you swap back for stock. Lesson is one minute on why the price moved, and it unlocks the first purchase bonus. "Try it" makes a wallet in the browser and gives it a little devnet SOL, test USDC and test stock.

Home also shows the activity so far: test volume, purchases, wallets given test money, stock the shops put in and the newest actions, all read from devnet, our own testing included. The public devnet node reads history slowly, so the server takes what happened before from `app/config/activity.json` and reads only what is newer. Run `node scripts/activity.mjs` in `app/` now and then to bring that file up to date. `RPC_URL` points the site at a faster devnet node.

A wallet extension can't connect yet, and lessons 1 and 3 and the refund screen aren't built. A coin launched from the form gets no checkout on the site, because the shop has to sign each sale itself.

A launch is three transactions. The server builds them, makes the two one-time keys and tops the launcher's wallet up to 0.03 devnet SOL from the test launch fund. On devnet it costs about 0.011. The browser wallet becomes the shop.

The board only lists a coin if the chain shows the whole rule is on it: our hook on the coin, a rule that points at that coin's own curve and our gate, and a stock the site knows.

The demo shops are a charting app, a merch store with returns, a coffee roaster and a game top-up counter. All four names are made up. Their names, items and prices are in `app/config/shops.json`, and their addresses are in `app/config/devnet.json`.

    cd code && npm ci && node demo.mjs     # needs the devnet wallet. Writes app/.env.local
    cd ../app && npm ci && npm run build && npm start

`demo.mjs` writes the server's keys to `app/.env.local`: the shops, the lesson key, the guest fund and a secret for lesson passes. None of them can change the programs. The file is never committed. On a host such as Vercel, set the root directory to `app` and put those values in the host's secret settings.

`node test/flow.mjs` in `app/` runs the whole path on the local simulator with the same server code, launch and board included, and checks that the site's instructions match the tested ones. `node test/local-site.mjs` after a build serves the whole site against the simulator, so you can click through it without devnet.

What the demo relies on:

- Gular's server decides who finished a lesson, and anyone who reads the code can answer the questions.
- The price of a shop's item comes from the server, but nothing checks that goods are ever delivered.
- Guest and launch limits are kept in memory, and a host that restarts often forgets them. The real stop is that the test fund holds only so much.
- Anyone can put a name on a coin, so a name on the board proves nothing about who launched it.
- Lessons 1 and 3 and a checkout for launched coins are not built.
- Swap back through the site. Selling straight on Meteora skips the safety pot.

## The lesson key

The rewards program accepts lessons signed by one key only, Gular's. Its public half is set when the program is built: `LESSON_KEY=<public key> bash build.sh`. The private half stays on the lesson server. `devnet.mjs` works it out from the wallet file.

## Keep out of this repo

Wallet keys, `.env` files and API keys. `.gitignore` covers the usual names, but check before you commit.
