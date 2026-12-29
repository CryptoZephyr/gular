# Gular

**The launchpad for coins you can't buy.**\
**Shop. Earn the coin. Swap it for stock.**

## The problem

On 20 November 2025, Jesse Pollak, the founder of Base, launched his creator coin. Snipers bought more than half of the 500 million coins on sale in the same block the sale opened, and two of them made about $1.3 million ([DL News](https://dlnews.com/articles/defi/how-snipers-scooped-over-1m-from-base-creator-jesse-token/), with onchain data from Arkham).

A shop that launches a coin to reward its customers can run into the same thing. A normal launchpad sells the coin to anyone, so bots can get it first and traders can dump it, and the customers are left holding a coin backed only by what other traders paid for it. Anti-bot fees make sniping cost more, but the coin is still for sale.

## What Gular does

Gular is a launchpad on Solana that takes the coin off sale. A shop launches its own coin on Meteora's Dynamic Bonding Curve, and the only way to get it is to buy something from the shop. Each part is there for a reason.

| What goes wrong | What Gular does about it |
|---|---|
| Bots buy the coin before customers do | A transfer hook refuses every outside buy |
| The coin is only worth what other traders pay | Every purchase puts stock into the coin's curve, and that stock sets the price |
| The last people to leave lose out | A safety pot tops up each swap back on Gular to at least the stock put in for that customer |
| Someone buys, takes the coin, then asks for a refund | Where a shop takes returns, the coin waits until the window ends, and a refund takes the stock back too |
| Meteora removes the hook when a curve fills, so bots could come back | The curve is shaped so that, in practice, it never fills |

Try it at https://gular-hq.vercel.app, with no wallet to install. It runs on Solana devnet, so the money and the stock are test tokens with no real value. The contracts haven't been audited, and nothing is on mainnet.

| Home | A refused buy | Swap back |
|---|---|---|
| ![Home page with the activity read from devnet](docs/screens/home.png) | ![The site refusing a direct buy of the coin](docs/screens/refused.png) | ![My coins, showing what a swap back pays](docs/screens/swap-back.png) |
| Launch form | A purchase | The lesson |
| ![Launch form with reward, return window and holder price](docs/screens/launch.png) | ![A paid purchase with the stock put in](docs/screens/paid.png) | ![A curve showing how stock sets the coin's price](docs/screens/lesson.png) |

## How it works

```mermaid
flowchart LR
    C([Customer]) -- pays test USDC --> S([Shop])
    S -- puts stock in --> K[("The coin's Meteora<br/>bonding curve")]
    K -- coin --> C
    C -- swaps the coin back --> K
    K -- stock --> C
    P[("Shop's safety pot")] -. tops up to the stock put in .-> C
    O([Anyone else]) -- tries to buy --> H{Gular's transfer hook}
    H -- refused --> O
```

1. A shop launches a coin and picks what a purchase earns, how long returns are allowed and what holders get off.
2. A customer buys something. In one transaction the payment goes to the shop, and the shop puts stock into the coin's curve for that customer. With no returns the coin arrives at once. With a return window it arrives when the window ends, and a refund inside the window takes the stock back along with it.
3. The curve sets the coin's price from the stock inside it.
4. The customer swaps the coin back for stock whenever they like, and the safety pot covers any shortfall.

The coin carries Gular's transfer hook, a small program Token-2022 runs on every move of the coin. It lets the coin move only as a reward or a swap back, so it can't be bought on its own or sent to someone else. Gular's curve ends in a very long flat stretch, which is what keeps it from filling.

## User guide

No wallet to install and no real money.

As a customer:

1. Open https://gular-hq.vercel.app and press Try it. The browser makes a test wallet and the site sends it a little devnet SOL, test USDC and test stock.
2. Optional. Open Lesson, read why the price moves and answer two questions. Your first purchase then gets 5% more in stock.
3. Open Shop and buy something at one of the four demo shops.
4. Press "Can I just buy the coin?" under a shop. The transaction is sent and refused on devnet, and the site links to it.
5. Open My coins and press Swap back for stock. You see what you'll get before you confirm.
6. To see a return window, buy the hoodie at Low Brim. The coin waits 2 minutes and then arrives.

As a shop, open Launch, name the coin, choose what a purchase earns, the return window and the holder price, and press Launch on devnet. The coin appears on the launch board on Home. It doesn't get a checkout on the site yet, so only the four demo shops can sell.

The demo shops are Wicklight Charts, Low Brim, Slow Kettle and Respawn Counter. All four names are made up. Their items and prices are in `app/config/shops.json`.

## On devnet

### Addresses

| What | Address |
|---|---|
| Transfer hook program | [`Bfn7uwcGvrwqzhn2s3ATYoUM4CK6i2jBQmphkNh2Hb4B`](https://explorer.solana.com/address/Bfn7uwcGvrwqzhn2s3ATYoUM4CK6i2jBQmphkNh2Hb4B?cluster=devnet) |
| Rewards program | [`GMkfsbMBJtWTnGR4wJoEbJ7PYnBG6Fsf1kxpkeSQLusM`](https://explorer.solana.com/address/GMkfsbMBJtWTnGR4wJoEbJ7PYnBG6Fsf1kxpkeSQLusM?cluster=devnet) |
| Test stock | [`Ft37ahat1cR4b2VFyX3ebGaEfb6VxAskpWeHpYjtnuDZ`](https://explorer.solana.com/address/Ft37ahat1cR4b2VFyX3ebGaEfb6VxAskpWeHpYjtnuDZ?cluster=devnet) |
| Test USDC | [`GKwtB1K3PzhTGVXxHjMnF6TvDFw34syLfqdgZm6VhPfD`](https://explorer.solana.com/address/GKwtB1K3PzhTGVXxHjMnF6TvDFw34syLfqdgZm6VhPfD?cluster=devnet) |

| Demo shop | Coin | Curve pool |
|---|---|---|
| Wicklight Charts | [`G2mfegrG4xrkFnFXn14YzYSuaxGdKP7s7EHsq9NCUvXY`](https://explorer.solana.com/address/G2mfegrG4xrkFnFXn14YzYSuaxGdKP7s7EHsq9NCUvXY?cluster=devnet) | [`5xeQwhM9G7eB7M4suPUTkrvLtamfKwyqaVi4K7qBhYqz`](https://explorer.solana.com/address/5xeQwhM9G7eB7M4suPUTkrvLtamfKwyqaVi4K7qBhYqz?cluster=devnet) |
| Low Brim | [`GtbwV1zJxgRFeFyWG5HsLWue5oyo8znxa8CfoACPNTLe`](https://explorer.solana.com/address/GtbwV1zJxgRFeFyWG5HsLWue5oyo8znxa8CfoACPNTLe?cluster=devnet) | [`8TbdAKo1uhs4ekMbJmmLfEfBT89URo3Ey9APLqRtsw3Z`](https://explorer.solana.com/address/8TbdAKo1uhs4ekMbJmmLfEfBT89URo3Ey9APLqRtsw3Z?cluster=devnet) |
| Slow Kettle | [`AmBL2gSg91CRVLNeboKwqrsJPEM3m2GMJEoxSN2ayE3v`](https://explorer.solana.com/address/AmBL2gSg91CRVLNeboKwqrsJPEM3m2GMJEoxSN2ayE3v?cluster=devnet) | [`44NQysT9cbNe946dkE81ShUBLVRMtQmaxtF3fjVG94pT`](https://explorer.solana.com/address/44NQysT9cbNe946dkE81ShUBLVRMtQmaxtF3fjVG94pT?cluster=devnet) |
| Respawn Counter | [`6u1yQvCMrQrpVet4xqwk3MH88ReHK8ZVN2R5pQqK4Gne`](https://explorer.solana.com/address/6u1yQvCMrQrpVet4xqwk3MH88ReHK8ZVN2R5pQqK4Gne?cluster=devnet) | [`6KoU5jgoJCW6CSJXZgct1rwVwvs1W26y8VjGRk3Hjeou`](https://explorer.solana.com/address/6KoU5jgoJCW6CSJXZgct1rwVwvs1W26y8VjGRk3Hjeou?cluster=devnet) |

### The seven proofs

Run from `code/devnet.mjs` on Dec 27, 2026. They used the first demo coin and its own test USDC, listed at the end of [RESULTS.md](RESULTS.md).

| What it shows | Transactions |
|---|---|
| Both programs deploy | [hook](https://explorer.solana.com/tx/4hNj9r7sDKR9zB7rsXcKdLiZ4MfyQrbtvmnkFt6wMoeLg8LpX8BbNTp1ZBVQR9rUXBBrpANKr6cGwMGbMPeRNR2D?cluster=devnet), [rewards](https://explorer.solana.com/tx/2ZNLVvxY91KCCNXSnArV5vJUDHZ7m129YzpVUfRWxPSufnqvxCggH85AmLZkDPee8EBpw14mHvVWptL4pxkmnsAM?cluster=devnet) |
| A coin launches with the one-way rule and a curve that never fills | [curve](https://explorer.solana.com/tx/3Z3AFU7WrreD7EYW3uNL3WNkmo3priWGu65wXJMfQSKAr2FXBjw9ipzms6rRvT4pB3VX7NnnNxbh2GaJY2GgvjUp?cluster=devnet), [pool and rule](https://explorer.solana.com/tx/3ZAPAqWZ656KR8nxJGJv5oq2v7h7fMFhPtqiutSVMjHRV3qafrL2nzc5ad4ty7HnUuJTEW1b2oyzVL7sQpiKoDvm?cluster=devnet) |
| An outsider's buy is refused | [refused buy](https://explorer.solana.com/tx/41Rhkr5kAF3qxba5KKw1RHoydZEDSNShfWCu3AuijXtQ6nxm42n58yXN6fHteZWjYjaePXsWEACeraM2HurQ9oUV?cluster=devnet) |
| Payment, reward and lesson bonus go through together | [checkout](https://explorer.solana.com/tx/5sRaNVdPP3ZytWLJM6JLd7jEcmFZfZ9195yekApTxYWyauF6GYa1Skrhj4dXMcWjoqK3irQ2rnQnZnqwNkC3FuB9?cluster=devnet) |
| A refund returns the money and the stock together | [purchase](https://explorer.solana.com/tx/24iJiUUkTb5vei1Zfb2hH4KJjH52BR9mgo2XBoo4u9o8Aiyq3ZpvZX9uPbfJSPUoLQSXKZpKX8VcanShKKVEsca4?cluster=devnet), [refund](https://explorer.solana.com/tx/3pt3QQ6HJfDKXSzdv9Ce2MSEeCpofwNXuQDt7cpHN2aLMD7EnaVNeEXsn8AT3q4TSJApXzABAdKVDfRftM5vR7hQ?cluster=devnet) |
| A holder pays $95 for a $100 item | [checkout](https://explorer.solana.com/tx/23o816BJKKaiCcVFGayCckuGnEfug5GBUtSFRFaX11F561F6RJbtmRuC71iv2DApJYkDGoo8n3Zao6W6e6ASaZVY?cluster=devnet) |
| Swap back pays at least the stock put in | [swap back](https://explorer.solana.com/tx/5ykeFHKoDM9T9Xrh7ri4t1PgCFKNdEqieAHDsQgU927FgUKJrTD65jsrtZUBBRbbmoPPLGDgfZxVaWWMtAd7U95o?cluster=devnet) |

### From the live site

One guest wallet on Dec 29, 2026, the same run that's in the screenshots.

- [A $15 purchase at Wicklight Charts](https://explorer.solana.com/tx/21BQALD96ZNrPEX3EafQCjn4rkK2ik7oapR7YRWR1A3qWZvB4oEqAPVm4NyhioZ2aX5EPDHnVzZsX5pKnMAvTE8b?cluster=devnet)
- [A direct buy of the coin, refused with error 8005](https://explorer.solana.com/tx/29VENi435QXi5vg4DMWZnv8esibwyDL1obR6Cyhe7AuuTWV2MG4iTtdUucnC5QM3QLiAWa5CyDMqaQe5SjsszFu8?cluster=devnet)
- [The swap back](https://explorer.solana.com/tx/4hFH4FepkfTTqaLD6qUj8uiqpeiFvhHZaYcuKWvQge7yFwyyHMj2vHJRKSq5YBcvzuvMpKtmY3Uyad9W5zW48HKH?cluster=devnet)

## Limits

- The curve never graduates, on purpose. If it did, the hook would come off and the coin could be bought and sent freely.
- Swap back through the site. Selling straight on Meteora skips the safety pot.
- The promise is in stock. If the stock loses value, so does what you hold.
- The stock's issuer can pause its token, and then nobody can swap back until it's unpaused. Real stock token issuers can also take tokens back.
- The stock here is a stand-in token. Real stock tokens aren't on devnet.
- Gular's server decides who finished a lesson, and anyone who reads the code can answer the questions.
- A shop's prices come from the server, and nothing checks that goods are ever delivered.
- Both programs can still be upgraded by whoever holds the devnet wallet, so the rule isn't locked yet.
- Meteora has code, not released when it was checked, that would let its operators remove a coin's hook. Once that ships, the one-way rule also depends on trusting Meteora.
- A coin launched from the form has no checkout on the site, because the shop has to sign each sale itself.
- A wallet extension can't connect yet. Lessons 1 and 3 and a refund button aren't built. The refund rule is in the program and tested.
- Anyone can put a name on a coin, so a name on the launch board proves nothing about who launched it.
- Guest and launch limits are kept in memory, and a host that restarts often forgets them. The real stop is that the test fund holds only so much.

## What's in the repo

- `app/` the site (Next.js). [app/DESIGN.md](app/DESIGN.md) is its design system
- `code/programs/hook.c` the one-way rule for the coin
- `code/programs/rewards_pot.c` rewards, safety pot, lesson bonus, refunds and holder perks. This is the main one
- `code/programs/rewards.c` the first rewards program, kept because the early tests use it
- `code/programs/evil_hook.c` a bad hook, used only to attack ours in a test
- `code/t*.mjs` and `code/extras.mjs` the tests
- `code/devnet.mjs` deploys to devnet and runs the seven proofs. `code/devnet-local.mjs` lets it rehearse on the simulator
- `code/demo.mjs` sets up the demo shops on devnet
- `inputs/` where the tests keep Meteora's two programs. They're downloaded on the first run and aren't stored here. [inputs/README.md](inputs/README.md) says from where
- [RESULTS.md](RESULTS.md) every result, what failed and what the build must do
- [INVENT.md](INVENT.md) what Meteora Invent can and can't do for the launch

The contracts are small C programs. They passed their tests as written, so they weren't rewritten in Rust for this build.

## Tests

Every spike runs in the local simulator with fake balances. Nothing touches devnet or mainnet. You need Node 20 or newer, Python 3 and clang. To run them all:

    cd code
    bash run.sh

The first run installs the test packages from `package-lock.json`, downloads [Meteora's two programs](inputs/README.md) and makes a throwaway lesson key, and each run compiles the programs with that key. Compiled programs go to `code/build/` and full output goes to `code/out/`. Neither is in the repo, so clang is needed on a fresh copy. The last line counts what passed and what failed.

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

## Run the site

    cd code && npm ci && node demo.mjs     # needs the devnet wallet. Writes app/.env.local
    cd ../app && npm ci && npm run build && npm start

`demo.mjs` writes the server's keys to `app/.env.local`: the shops, the lesson key, the guest fund and a secret for lesson passes. None of them can change the programs. The file is never committed. On a host such as Vercel, set the root directory to `app` and put those values in the host's secret settings.

`node test/flow.mjs` in `app/` runs the whole path on the local simulator with the same server code, launch and board included, and checks that the site's instructions match the tested ones. `node test/local-site.mjs` after a build serves the whole site against the simulator, so you can click through it without devnet.

A launch is three transactions. The server builds them, makes the two one-time keys and tops the launcher's wallet up to 0.03 devnet SOL from the test launch fund. On devnet it costs about 0.011. The browser wallet becomes the shop.

The board only lists a coin if the chain shows the whole rule is on it: our hook on the coin, a rule that points at that coin's own curve and our gate, and a stock the site knows.

Home also shows the activity so far: test volume, purchases, wallets given test money, stock the shops put in and the newest actions, all read from devnet, our own testing included. The public devnet node reads history slowly, so the server takes what happened before from `app/config/activity.json` and reads only what is newer. Run `node scripts/activity.mjs` in `app/` now and then to bring that file up to date. `RPC_URL` points the site at a faster devnet node.

## The lesson key

The rewards program accepts lessons signed by one key only, Gular's. Its public half is set when the program is built: `LESSON_KEY=<public key> bash build.sh`. The private half stays on the lesson server. `devnet.mjs` works it out from the wallet file.

## Keep out of this repo

Wallet keys, `.env` files and API keys. `.gitignore` covers the usual names, but check before you commit.

## License

Gular is [MIT licensed](LICENSE). Meteora's two programs aren't part of it and aren't stored here, because they're under [Meteora's own licence](inputs/README.md). Everything installed from npm keeps its own licence, including the site's two fonts, which are under the SIL Open Font License.
