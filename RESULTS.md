# Gular spikes 028 to 041

Run Dec 26, 2026, in a local simulator (LiteSVM 1.6.0) with fake balances. No wallet, no devnet, no mainnet.

## Verdict

Gular works while the curve is open. It breaks when the curve completes. So design the curve so it never completes, which I tested and it holds.

| Spike | Result | Measured | Expected |
|---|---|---|---|
| 028 One-way curve | PASS | Reward and sale both work. 4 calls deep (limit 5). Over 7 runs a reward cost 66k to 80k compute units including opening the customer's account, and a sale 59k to 68k (it varies with the random test addresses). The customer gets 99.5% back on an immediate sale | Depth close to the limit |
| 029 Attacks | PASS | 22 attacks, 22 refused, nothing left the curve. Customers could still sell after all of them | All refused |
| 030 Cheating shop, 1.25x | PASS | 2.4 / 5.7 / 10.5% of customer rewards (2.6 / 6.0 / 11.2% counting the shop's share of trading fees) | 2.4 / 5.7 / 10.6% |
| 030 Cheating shop, 2x | For comparison | 9.0 / 19.7 / 32.6% | 9.0 / 19.7 / 32.7% |
| 031 Everyone leaves, worst order | PASS | Last out gets 79.8% at 1.25x and 50.0% at 2x. No stuck sale in 100 exits, or in 414 random ones | 80% and 50% |
| 032 Programs made final | PASS | Upgrade, close and taking the key back are all refused: "Program not upgradeable", "Account is immutable". Sales and rewards still work | Same |
| 033 Curve completes | FAIL as designed | See below | Customers keep a fair exit |
| 033 with the fix | PASS | Hook stays on, nobody stuck, last out gets 79.9% | 75% or more |
| 034 Real-style stock | PASS | See 034 below | Works like a plain stock |
| 035 Safety pot, floor holds | PASS | Nobody got less than was put in for them. Biggest shortfall 1 raw unit (0.000001 stock) | Nobody short |
| 036 Safety pot, attacks | PASS | All refused. A cheating launcher never profited | Refused or unprofitable |
| 037 Safety pot, real-style stock | PASS | Dividend, split and pause all keep the promise | Promise kept |
| 038 Lesson bonus at checkout | PASS, with one hole outside the program: refunds | Payment, reward and bonus land in one transaction or not at all. 28 bad transactions refused | All or nothing |
| 039 Refund rule | PASS | Refund and reward undo together, part refunds too. 27 attacks refused. 560 random sales, nobody short | Nobody keeps both |
| 040 Holder perks | PASS | A discount for customers at the shop's level, checked inside the payment. 42 bad attempts refused. 720 random sales, nobody short | Only real holders get it |

## What breaks in 033

1. The last reward completes the curve and removes the hook in the same transaction. From then on coins move freely between wallets and the one-way rule is gone.
2. Between that reward and the migration nobody can sell. Error: `PoolIsCompleted` (6013).
3. Migration is two transactions and anyone can run them, a stranger did it in the test. After that every customer can sell on DAMM v2, and outsiders can buy too.
4. The exit gets much worse. If everyone leaves after migration at 1.25x, the last one out gets 22.5% and the group gets 52.5% in total, against 79.8% and 99.5% before completion. About 47% of the stock stays behind in the pool. In this test that liquidity is locked for good. If the shop kept it unlocked, the shop could take it.

This is maths and not a bug. The curve holds all the stock between 1x and 1.25x. DAMM v2 spreads it from zero to infinity.

## The fix that worked

Keep the 1.25x ramp, then add a second flat stretch at the top price that is about 1000 times bigger. The curve never fills in practice, so the hook is never removed and migration never happens. Filled to twice the ramp and then fully emptied: hook still on, no stuck sale, last out 79.9%, group 99.5%. The curve was 0.2% of the way to completing.

## Things the build must do

- Pay rewards only into accounts whose owner can't be changed. Without this, a customer can hand over the whole token account to a stranger, which gets around the transfer ban. I built a version without the check and the trick worked. The hook here refuses it (8006 AccountOwnerCanChange).
- Make BOTH programs final, the hook and the rewards program. With the hook's key still live, one bad upgrade or a close froze every customer's sale. A changed rewards program could hold the door open for outsiders.
- Create the pool and set up the hook in one transaction, signed by the coin's own key, so nobody can set the rules first.
- The hook must fail if its extra accounts are missing. Token-2022 calls it anyway.

## Limits of this run

- The curve program file used here is version 0.2.0 (June 2026). I matched its function and error names against Meteora's git history. The current source is newer: 0.2.2 plus unreleased changes. I read the difference and the swap and hook path is nearly the same, but I didn't run the newer one.
- I can't say which version is live on devnet. A devnet run is the only proof of that.
- The file came from another project's public repo, so at the time I couldn't prove it was Meteora's own build. On Dec 29 I found it matches, byte for byte, the test copy in Meteora's [dynamic-bonding-curve-sdk](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk) repo at commit `5ce6429`. The programs deployed on devnet and mainnet are different builds.
- Both Gular programs ran as real Solana bytecode, so the compute numbers are real. They are small C test programs, not audited, not the final build. An Anchor version will cost more.
- The unreleased source adds a function that lets Meteora's operators remove a coin's hook. Once that ships, the one-way rule also depends on trusting Meteora.
- The stock was a plain SPL token. A Token-2022 stock with an issuer "permanent delegate" was refused as the curve's stock (`InvalidQuoteMint`). In newer versions Meteora has to approve such a token first (a "token badge"). Meteora announced curves paired with Backpack stocks in September 2026, so some are approved. Check the exact stock before mainnet.
- A customer can still sell the private key of a whole wallet. No program can stop that.
- The simulator has no real network, so nothing here covers congestion, priority fees or two people selling in the same block.

## Against the paper estimate

The numbers in the Expected column were worked out on paper first. They were right on 030 and 031, within 0.2 points everywhere. What it missed is completion: its 80% floor only holds while the curve is open. I also tried a patient shop that buys low and sells high over and over. In the five patterns I ran it made at most 6.6% at 1.25x, so repeating didn't beat the one-time 50% cheat. The floor caps the damage anyway: at 1.25x no customer can get back less than about 79.8% while the curve is open.

## Rerun

    cd code && bash run.sh

About 15 seconds after the first install. Needs node 20 or newer, python3 and clang. Since the pot tests were added it takes about 45 seconds. Expect one `BAD` line, which is the 033 failure above. A run writes its full output to `code/out/`, which isn't kept in the repo.

- `code/programs/hook.c` the one-way hook
- `code/programs/rewards.c` the rewards program
- `code/programs/link.py` turns clang's output into a Solana program, because the normal Solana tools couldn't be downloaded where this was built
- `code/t028.mjs` to `t033.mjs`, `extras.mjs` the tests

## Spike 034: a stock built like the real ones (added Dec 27, 2026)

Run with `node t034.mjs` in `code/`. The stock is a Token-2022 mint with the features xStocks and Backpack stocks are reported to carry (permanent delegate, pausable, scaled amount, default account state, inactive transfer hook), except the confidential transfer one.

- Rewards and sales work at depth 4 (first reward 82k compute units), an outsider's buy is refused, and 40 customers can all leave (last one out 80.8%).
- Sales keep working after a 2-for-1 split.
- If the issuer pauses the stock, nobody can swap back until it unpauses. The app must say so.
- NOT tested: opening the curve on such a stock. That needs Meteora's token badge, which arrived in version 0.2.1, and our program file is 0.2.0. The pool was opened on a plain token and the token was then changed in the simulator.

## Spikes 035 to 037: the safety pot (added Dec 27, 2026)

**Verdict: it works.** A customer who swaps back through Gular always gets at least the stock that was put in for them, whatever order people leave in and whatever the launcher does. The promise is in stock, not in dollars. New program: `code/programs/rewards_pot.c`. The hook is unchanged.

### How it works

Each customer coin account has a record: stock put in, and coins received. The program keeps `pot >= stock put in - coins held x start price x (1 - fee)`. That is enough in any order, because the curve can never pay less than the start price, and each swap back lowers the debt by at least as much as it takes from the pot. A reward pulls any missing pot stock from the launcher in the same transaction, or it is refused.

### 035 Floor holds

| Test | Result |
|---|---|
| Ramp 99% full, 100 leave, worst order | Everyone 100% or more, shortfall 0 |
| 3x the ramp (flat top), 100 leave, worst order | Everyone 100% or more, shortfall 0 |
| 24 random runs, 1,714 rewards, 964 swap backs, with dust, repeat rewards, partial swap backs and direct sales | 0 stuck, biggest shortfall 1 raw unit |

Rounding: I allowed 3 raw units (0.000003 stock) per swap back. The most seen was 1.

### 036 Attacks

Refused: made-up, borrowed and cross-launch records, someone else's coins, a missing signature, claiming twice, a fake or swapped pot, pool, gate, curve program or token program, wiping another customer's promise, a launcher taking more than the spare stock, a launcher transferring or closing the pot, setting up twice, a backwards reward, and a launch with minting rights, a changing fee, a worthless pot or a pot the launcher owns. All attacks from spike 029 were also run again on the new program and refused.

Selling directly on Meteora loses the top-up for those coins. The record shrinks to what the customer still holds the next time it is used, and anyone can trigger that, so it can't be used twice.

Cheating launcher at 1.25x, profit as a share of real customers' rewards:

| Rewards itself first | Without the pot | With the pot, customers still holding | With the pot, after they leave |
|---|---|---|---|
| 10% | +2.4% | -9.4% | -3.6% |
| 25% | +5.7% | -7.5% | -1.5% |
| 50% | +10.5% | -4.8% | -0.2% |

Going in and out up to 40 times, and 30 random cheating launchers, never made a profit either. Best case was -0.1%. This follows from the maths too: every real customer gets back at least what was put in, so nothing is left for a cheat to win.

### 037 Real-style stock

- Dividend (multiplier 1 to 1.02) and 2-for-1 split: the promise is kept in raw stock, so the growth lands inside it. Nothing in the pot changes.
- Issuer pauses the stock: swap backs, rewards and launcher withdrawals all wait. The books don't move, and everything works again after the unpause.
- The issuer's permanent delegate can seize the pot, like any balance of that stock. The program then still lets customers leave at the curve price.
- Same setup limit as 034: the launch was opened on a plain token that was then changed in the simulator.

### What it costs a launcher

| How full the ramp is | Extra locked for the next $1 of rewards |
|---|---|
| Just started | $0.006 |
| 25% | $0.06 |
| 50% | $0.11 |
| 75% | $0.16 |
| Full, and on the flat top | $0.20 |

Hard limit $0.204, which is 1 - 0.9975 x 0.9975 / 1.25. Over a whole ramp it averages $0.11. At 3x the ramp it averages $0.17. It is locked and not spent: when everyone left in the worst order, 5.7 cents per $1 was used after a full ramp and 4.3 cents at 3x, and the rest was free to take back.

### Where the paper model was off

The floor formula is right. The "up to 11.7% on the ramp" is too low. When old customers leave and new ones keep joining near the top, the pot needed climbed to 19.7% of the rewards still held without leaving the ramp. So plan for 20.4% everywhere and call the 11 to 12% an average.

### Costs on chain

Still 4 calls deep out of 5 for both rewards and swap backs. About 59k to 80k compute units each. The biggest transaction was 997 bytes of 1,232.

### Things the build must do

- Make the rewards program final. With the pot inside it, an open upgrade key could empty the pot.
- Refuse a launch with minting rights, a changing fee or a fee taken in coins. Any of these breaks the floor. The program checks all three.
- Tie records to one launch as well as one customer. My first draft didn't, and a record from one launch could have cleared debts in another. Fixed before testing.
- Handle dust sent early to a customer's record address, or a griefer can block their rewards. Fixed and tested.
- Show in the app that swapping back on Meteora directly skips the promise.
- The program now stops rewards when the curve is 90% full, so the curve can't complete even if a launcher skips the flat top.

## Spike 038: lesson bonus, paid only at a real checkout (added Dec 27, 2026)

**Verdict: the idea holds.** One transaction takes the customer's test USDC, pays the normal reward and pays the lesson bonus. If any part fails, nothing moves. A lesson with no purchase gives nothing and writes nothing on chain. The one thing it can't cover is a refund after the sale.

### Design

- **Checkout** is one new instruction in `rewards_pot.c`. It moves the USDC itself, checks that exactly the price arrived in the shop's own account, then puts reward and bonus into the curve as one buy. Nobody tells the program what was paid.
- **Lesson proof** is Gular's lesson key signing that exact purchase, next to the customer and the shop. There is no pass to steal, lend or reuse, and a lesson costs nothing on chain.
- **One bonus per wallet**, across all shops, and only on its first purchase at that shop. A marker account records it.
- **Shop terms** are set by the shop: reward rate, bonus rate, biggest bonus per sale, number of bonuses. Rates are in stock per USDC, so the shop must update them when the stock price moves.

### Does it fit

| | Size (limit 1,232 bytes) |
|---|---|
| First purchase with bonus, plain | 1,342, does NOT fit |
| Same, coin account already open | 1,300, does NOT fit |
| Same, with an address lookup table | 725, fits |
| Repeat purchase, no bonus, with the table | 595 |

The lookup table is the fix. It holds 23 fixed addresses and costs the shop about 0.0047 SOL once. Call depth stays 4 of 5. Compute was 77k to 101k units. In the test the table was written straight into the simulator, so creating one for real is not tested.

### All or nothing

Customer short of USDC, too few coins out, shop out of stock, stock for the reward but not the pot, and a later step failing: each time the money, coins, pot, cap and marker all stayed as they were.

### Attacks refused

No lesson, forged lesson, borrowed lesson, price changed after signing, same purchase sent twice, two bonuses in one transaction, second purchase, bonus at a second shop, swapped marker, another shop's terms, a shop whose lesson key the attacker owns, rewritten terms, fake USDC, fake till, paying yourself, paying from the shop's till, $0 price, fake payment program, less arriving than the price, coins to someone who isn't paying, charging a customer who never signed, checkout without the shop, and going over the shop's cap.

### Money

| Who | Result |
|---|---|
| Lesson bots that never buy | $0 |
| 50 wallets, curve barely moves | Get back 1.00x the stock put in for them |
| 50 wallets fill the whole climb alone | 1.05x |
| 50 wallets first, honest buyers after, fakes leave first | 1.21x |
| Any order at all | Never above 1.25x, because the curve pays between 1x and 1.25x |
| Shop buying from itself for the bonuses | Loses, best case -1.0% |

The shop pays all of it. Honest customers still got 100% or more every time, and the pot promise held over 480 purchases with bonuses in them.

So a shop's highest cost is `number of bonuses x biggest bonus x 1.25`. Example: 50 bonuses of $5 is $312 at most. The normal reward comes on top.

| Reward + bonus | Most it can cost the shop per $1 sold | An honest shop is safe when its margin is above |
|---|---|---|
| 2% + 5% | 8.75 cents | 8.75% |
| 2% + 10% | 15 cents | 15% |
| 2% + 20% | 27.5 cents | 27.5% |

Someone with many wallets makes money only if they can resell the goods for more than the price minus that cost. So never offer the bonus on gift cards, top-ups or anything close to cash.

### What the program can't stop

1. **Refunds.** A customer buys, gets the coins, gets a refund the next day and keeps the coins. In the test that was about $70 on a $1,000 sale. This hits the normal reward too, not only the bonus. The shop must take the coins' value off the refund, or only pay rewards after the refund window.
2. **A careless shop server.** If the server signs any transaction a customer hands it, the customer can add "send my payment back" to it, and that worked. The server must build the transaction itself. The same goes for the lesson key, which should also hold no money.
3. **Account fees.** Opening a new customer's accounts costs the shop about 0.0033 SOL, and the customer can close one later and keep about 0.0015 SOL. Set a minimum purchase.

### Who has to be trusted

- **Gular's lesson server** says who finished a lesson. If its key leaks, bonuses go to people who took no lesson, but each still needs a paid sale, the shop's signature and room under the cap.
- **The shop** sets the price and signs each sale. It can only cheat itself.
- In this test each shop names the lesson key it accepts. The real build should fix Gular's key in the program.

### Also changed

- Account addresses are now derived by the program and not taken from the caller. Before, a second valid address could have given one wallet a second bonus. All earlier spikes were run again after this and still pass.
- `rewards_pot.c` still has the older reward instruction that needs no payment, because the earlier tests use it. Remove it in the real build so every reward goes through checkout.

Tests: `code/t038.mjs` and `code/t038b.mjs`, both in `run.sh`. Clean rerun of everything: 179 passed, 1 expected failure (033).

## Spike 039: the refund rule (added Dec 27, 2026)

**Verdict: it works, and it closes the refund hole from 038.** Until the return window ends, the reward waits. The shop gets the stock back only by sending the same USDC back to that customer in the same transaction. After the window the shop can't touch it.

### How it works

- **Checkout:** USDC goes to the shop, and the reward and bonus stock goes into the pot under a waiting record for that customer. The shop also sets aside 20.5% extra, the most the safety pot could need, so a later claim never depends on the shop.
- **Claim:** after the window, anyone can send it, but the coins only go to the customer's own normal coin account. So the shop or Gular can deliver the coin and the customer does nothing.
- **Refund:** before the window ends, all or part.
- **The window** is fixed in the record at the sale, and the customer signs for its length. The longest allowed is 90 days.
- **0 days** uses the 038 checkout and the coin arrives at once.

### Does it fit

| Step | Size (limit 1,232) | Compute | Depth |
|---|---|---|---|
| Checkout with bonus, reward waits | 892, no lookup table | 9k to 14k | 2 |
| Claim, opening the coin account | 1,008, no lookup table | 74k to 83k | 4 |
| Refund | 559 | about 3k | 2 |
| 0 day checkout, same as 038 | 725, still needs the lookup table | 77k to 101k | 4 |

Both things expected of this design held. The checkout fits without the table. The shop's lasting cost for a new customer with a bonus drops from about 0.0033 to 0.0007 SOL, when the customer opens their own accounts. It lends another 0.0014 SOL until the claim or refund. The customer then pays about 0.0026 SOL to claim. If the shop delivers the coin instead, the shop pays that part.

### Attacks refused

Claiming early (down to one second), twice, after a refund, after reviving the emptied record, into someone else's wallet, into a side account made in the customer's name, or on another launch. Keeping the record's rent. Refunding twice, after the window or after the claim, to another wallet, to the shop itself, in fake USDC, to a forged account, through a fake payment program, for more than was paid, for $0, by someone else, or by another launch's shop. Taking set-aside stock without refunding. A shop that spent the USDC and can't refund. A window that isn't the one the customer signed for, or over 90 days. Using the instant checkout at a shop that takes returns. Using a lesson bonus again after a refund.

A shop that changes its window after a sale changes nothing for that sale.

### Part refunds

Supported, because it was simple: give back 30% of the money, get back 30% of the waiting stock. The bonus shrinks by the same share. Rounding favours the customer by a few raw units.

### Price moves while the customer waits

8 random shops, 560 sales, 487 claims, 73 full and 79 part refunds. The price moved during 361 of the waits, from -20% to +25%, and the launcher kept taking every spare unit. Every claim bought with the full stock set aside, every swap back paid at least that much, and the books ended at zero.

What does change is the number of coins. If the price went up during the wait, the same stock buys fewer coins.

### Rewards nobody claims

They stay the customer's forever, and the shop can't take them. In the test a claim still worked 10 years later, after the shop had emptied its stock account. Until then the shop's 20.5% extra stays locked too, so a shop will want to deliver the coins itself once the window ends.

### What to know

- After a refund the customer's one lesson bonus is gone. The shop's bonus count goes back up, so nobody can burn a shop's cap with refunds.
- With waiting rewards the program checks one bonus per wallet, but no longer checks that it's the first purchase at that shop. The shop's server must do that.
- Once the window is over the program allows no refund, even if the shop wants one. The shop can still send money back itself, but the customer keeps the coin.
- If the stock's issuer pauses the stock, refunds and claims should both wait, because both move the stock. I didn't test this one with waiting rewards. A pause that lasts past the window would block a refund.
- At a claim, Meteora's program gets a signature that covers the whole pot. Meteora already holds all the stock in the curve, so this adds little new trust, but an audit should look at it.
- The program refuses new sales when the waiting rewards would no longer fit in the curve. All 7 of 7 accepted ones could still be claimed on a small curve.

Tests: `code/t039.mjs` and `code/t039b.mjs`, both in `run.sh`. Clean rerun of everything: 220 passed, 1 expected failure (033). `rewards_pot.c` now has a bigger gate and terms record, and the earlier spikes pass on it.

## Spike 040: holder perks (added Dec 27, 2026)

**Verdict: it works, and it's cheap to add.** The shop sets one level and one discount. The program checks the customer inside the payment and lowers the price itself. It fits in both checkouts. The one thing it can't do is make people stay: a customer can earn the level, use the discount once, and swap back.

### What counts towards the level

**The stock put in for the customer that they still hold.** Not the number of coins, and not rewards that are still waiting.

- **Fairer:** two customers each spend $1,000, one early and one after the coin price has climbed. The late one gets only 80% as many coins, so a coin count would ask them to spend 1.25x as much for the same perk. The stock put in is the same for both.
- **Simpler:** the safety pot already keeps this number for every customer. Nothing new is stored per customer, and a moving coin price never takes a perk away.
- **Waiting rewards don't count,** because the purchase behind them can still be refunded. The perk starts once the coins are claimed.

The level is an amount of stock, so its dollar value moves with the stock's price.

### Does it fit

| Checkout with the perk | Size (limit 1,232) | Compute | Depth |
|---|---|---|---|
| 0 day, with the lookup table | 569, same as without the perk | 52k to 58k | 4 |
| 0 day, no lookup table | 1,186, fits with 46 bytes to spare | same | 4 |
| Reward waits, no lookup table | 844 | about 7k | 2 |

The perk adds about 120 compute units at the 0 day checkout.

### Attacks refused (42 tries, nothing moved)

- **Not enough:** no coins, 1 raw unit under the level, one level split over 4 wallets.
- **Someone else's:** a rich customer's coins or record, a side account made in another customer's name, the rich customer's checkout without their signature.
- **Fakes:** another shop's coin or record, a coin the thief minted, a perfect copy of a record made by another program.
- **Moving coins around:** swapping back and then asking in the same transaction, selling 10% straight on Meteora first, burning 10% first, lending the coins to a friend at checkout, handing the coin account over.
- **The discount:** rewriting the terms, asking to pay $80 when the perk price is $90, borrowing another shop's discount, a 100% discount.
- **A shop that cheats:** the customer signs for the most they'll pay. If the shop cuts the discount after that, the payment fails.
- **Perk and lesson bonus on one sale:** refused. A bonus is for a first purchase and a perk is for a returning customer.

### Refunds

- Buying, getting the perk and then refunding the first purchase doesn't work. The perk only starts after the window and the claim, and by then that purchase can't be refunded.
- A discounted sale is recorded at the price paid. A $100 item bought at $90 pays its reward on $90, and refunds $90.

### Money

At $100 a stock, 2% reward and 10% off, one person spends $500 to earn the level, uses the discount once and swaps everything back:

| Discounted purchase | Shop gave | Per $1 of goods |
|---|---|---|
| $500 | $69 | 6.9 cents |
| $50,000 | $5,915 | 11.7 cents |

The most a shop can give, per $1 of list price:

| Reward | Lesson bonus | Discount | On a bonus sale | On a perk sale | Safe above this margin |
|---|---|---|---|---|---|
| 2% | 5% | 5% | 8.75 cents | 7.38 cents | 8.75% |
| 2% | 5% | 10% | 8.75 cents | 12.25 cents | **12.25%** |
| 2% | 5% | 20% | 8.75 cents | 22.00 cents | 22.00% |
| 5% | 5% | 10% | 12.50 cents | 15.63 cents | 15.63% |

The rule is: discount, plus 1.25 x reward on what's left. Reward, bonus and discount never land on one sale, so they don't all add up. Margin here means profit as a share of the list price, before Gular.

### Does the pot promise still hold

Yes. 8 random shops, half of them with a return window: 720 sales (224 with the perk), 105 refunds, 255 claims, 188 swap backs, 38 sales straight on Meteora, and the launcher taking every spare unit. The pot was never short, the biggest shortfall was 0 raw units, and the books ended at zero. The program was asked for a perk 456 times and gave the right answer every time. No shop gave away more than the limit above.

### What the program can't stop

- **Use it once and leave.** One transaction can even use the discount and swap back. The next purchase is back at full price. The shop is still safe if its margin is above the limit.
- **A group buying through one person.** Coins can't be lent or moved, but one customer at the level can buy for friends. A cap on the discount per sale would limit it. I left that out to keep it to one level and one discount.
- **Reselling** discounted goods below the shop's own price.
- **A lesson bonus counts towards the level.** With the numbers above, $143 of first purchase with a bonus earns the same level as $500 without one. Set the level with that in mind.
- The shop's own server still sets the list price. The program only checks the discount from it.

### Found while rerunning

One old control test in 032 passed or failed by luck. After a program is closed, the simulator can keep running its saved copy. Once I made it load the program again, the sale was blocked 40 out of 40 times, so the 032 result stands. I fixed the test. No Gular code was involved.

Tests: `code/t040.mjs` and `code/t040b.mjs`, both in `run.sh`. Clean rerun of everything: 276 passed, 1 expected failure (033).

## Before devnet: two contract fixes (added Dec 27, 2026)

**Verdict: both are in, and every test was rerun.** 278 passed, 1 expected failure (033).

- **The old reward with no payment is gone.** `rewards_pot.c` refuses that instruction (7104 NoSuchInstruction). A reward now comes only from checkout or from claiming a waiting reward.
- **Gular's lesson key is fixed inside the program.** A shop can't name its own any more, and the terms instruction takes one account fewer. The public key goes in at build time as `LESSON_KEY`. The tests use a throwaway key made on the first run.
- **The older tests now go through checkout.** Where they used the old reward, they buy it at a test shop that gives 1 raw stock per raw payment, so the stock amounts are unchanged. An attack that stacks a second instruction behind a reward now needs a lookup table to fit.
- **One refusal changed.** A reward run backwards is stopped at checkout (7036) instead of one step later (7015).
- **Three new checks:** the old instruction is refused, a shop can't sign its own lessons, and a forged lesson is refused at the waiting checkout. I broke each fix on purpose and the matching check failed.
- **Loader:** Solana's real loader accepts both new builds. The hook is 6,800 bytes and locks 0.035 SOL. The rewards program is 52,688 bytes and locks 0.269 SOL.

`rewards.c`, the first program, still has a reward with no payment. The early spikes use it, and it is never deployed. The sizes and compute units in the spikes above were measured before this change.

## On devnet (Dec 27, 2026)

All seven proofs passed on Solana devnet with `node devnet.mjs`, and every transaction below is finalized. The run cost 0.27 SOL.

The first try failed at the first deploy. Devnet no longer accepts new SBPF v0 programs, but the local simulator still does, so the rehearsal could not show it. `link.py` now writes v3 files. The contract source did not change and the tests gave the same results, 278 passed and the 1 expected failure.

1. Both programs deploy
   hook: https://explorer.solana.com/tx/4hNj9r7sDKR9zB7rsXcKdLiZ4MfyQrbtvmnkFt6wMoeLg8LpX8BbNTp1ZBVQR9rUXBBrpANKr6cGwMGbMPeRNR2D?cluster=devnet
   rewards: https://explorer.solana.com/tx/2ZNLVvxY91KCCNXSnArV5vJUDHZ7m129YzpVUfRWxPSufnqvxCggH85AmLZkDPee8EBpw14mHvVWptL4pxkmnsAM?cluster=devnet
2. A coin launches with our rule and the curve that never fills
   curve: https://explorer.solana.com/tx/3Z3AFU7WrreD7EYW3uNL3WNkmo3priWGu65wXJMfQSKAr2FXBjw9ipzms6rRvT4pB3VX7NnnNxbh2GaJY2GgvjUp?cluster=devnet
   pool and rule: https://explorer.solana.com/tx/3ZAPAqWZ656KR8nxJGJv5oq2v7h7fMFhPtqiutSVMjHRV3qafrL2nzc5ad4ty7HnUuJTEW1b2oyzVL7sQpiKoDvm?cluster=devnet
3. An outsider's buy is refused (8005, shown as a failed transaction)
   refused buy: https://explorer.solana.com/tx/41Rhkr5kAF3qxba5KKw1RHoydZEDSNShfWCu3AuijXtQ6nxm42n58yXN6fHteZWjYjaePXsWEACeraM2HurQ9oUV?cluster=devnet
4. Payment, reward and lesson bonus go through together, with a lookup table
   checkout: https://explorer.solana.com/tx/5sRaNVdPP3ZytWLJM6JLd7jEcmFZfZ9195yekApTxYWyauF6GYa1Skrhj4dXMcWjoqK3irQ2rnQnZnqwNkC3FuB9?cluster=devnet
5. A refund returns the money and the stock together
   purchase: https://explorer.solana.com/tx/24iJiUUkTb5vei1Zfb2hH4KJjH52BR9mgo2XBoo4u9o8Aiyq3ZpvZX9uPbfJSPUoLQSXKZpKX8VcanShKKVEsca4?cluster=devnet
   refund: https://explorer.solana.com/tx/3pt3QQ6HJfDKXSzdv9Ce2MSEeCpofwNXuQDt7cpHN2aLMD7EnaVNeEXsn8AT3q4TSJApXzABAdKVDfRftM5vR7hQ?cluster=devnet
6. A holder pays $95 for a $100 item
   checkout: https://explorer.solana.com/tx/23o816BJKKaiCcVFGayCckuGnEfug5GBUtSFRFaX11F561F6RJbtmRuC71iv2DApJYkDGoo8n3Zao6W6e6ASaZVY?cluster=devnet
7. Swap back paid 0.033000 test stock for 0.033000 put in (pot topped up 0.000168)
   swap back: https://explorer.solana.com/tx/5ykeFHKoDM9T9Xrh7ri4t1PgCFKNdEqieAHDsQgU927FgUKJrTD65jsrtZUBBRbbmoPPLGDgfZxVaWWMtAd7U95o?cluster=devnet

Addresses
   hook: Bfn7uwcGvrwqzhn2s3ATYoUM4CK6i2jBQmphkNh2Hb4B
   rewards: GMkfsbMBJtWTnGR4wJoEbJ7PYnBG6Fsf1kxpkeSQLusM
   lessonPublicKey: Eqk6m4rb6ZjpufmW1Etowv7XwuodU98wXE75nR8DVn3c
   shop: 7wv33s2TLx4164iBkD5rgYudMLy4jgu2MiqV3eKPcrmq
   testStock: Ft37ahat1cR4b2VFyX3ebGaEfb6VxAskpWeHpYjtnuDZ
   testUsdc: A4v4s4FdcnioGA7cG1nrjYg4CHbXFoi6qj4Hirgfmaci
   coin: ELEEUp5GJmTubxYTViRGvF92egu66o9JcSFm33Rxstda
   pool: DCCtE5rByPpyqeAzPG7XpUDfKGFqnp1fHDVGgPKfu3t5
   config: 5RjxHXTsnTsCGsrg6tRswXodKQdybBG6zBVecaPWm969
   lookupTable: HQ6u4bqMtQidktybAd2TfX3AED9vjAqAMcWvLhHNb8KB

## The site on devnet (Dec 28, 2026)

One guest wallet, run through the site in a phone sized browser. The site ran on a local server, before it was hosted. It's live now at https://gular-hq.vercel.app.

- Bought with the lesson bonus: https://explorer.solana.com/tx/5iRkumHLW8KBrQg5kyi14esWnAYArdb4yyY5n3SuSNZ9TtXHMpUbPtV7QZjXekm8myCnF3kTZ3FkvwJqaWXLD6DL?cluster=devnet
- Bought again at the holder price: https://explorer.solana.com/tx/3JFkrqsmEb8MUYvJzFLbQDcMMbZGYHCYY9qEDopWv7P9EjtEu2hGJDtZMxipEgYHXKxS4Vr9JNFAiq71QBdtvebd?cluster=devnet
- Tried to buy the coin, refused with 8005: https://explorer.solana.com/tx/2r7AoG1vD9nia62dJcsBhAn6bHG5dBhFGoxYKfzAAUvRCXb5jJfXCqos4zhq9jt6AfZyPEsfPA6WAK6JhjsM9bqg?cluster=devnet
- Bought at the shop with returns, coin held: https://explorer.solana.com/tx/4SHCkMHbxPoPWiozkuYYqZMgnNJf6CQKeDPqpr9xM6Sp24DdmnrVq3J3ckVxgdEUoagNqhQvhY1Vw8ynPxcopXzN?cluster=devnet
- Swapped back: https://explorer.solana.com/tx/2Lh7dQbmEB5LFxDg5JgQ6wiFBrFQV9zJmJa5sdqiLgCDkZhitP6Uz6B5aB4HcSHQZRB3CHYboZb85xxEvfkWKgTa?cluster=devnet

## A launch from the form, on devnet (Dec 29, 2026)

Viltrum, launched through the site with a guest wallet. Coin: https://explorer.solana.com/address/54fF2MxSsny47nQmX7sEzycaz2Bpr2UnVJjWccPoC1P9?cluster=devnet

- Curve: https://explorer.solana.com/tx/2rtghn3UhaADifxas5PpohGQtXgayw3EJ2Y7Vuj9K2PW1HMJBNhgVGQf8ybviCCGkyeHPhzYdXjSUf4ZBpBkb3pZ?cluster=devnet
- Safety pot, coin and our rule: https://explorer.solana.com/tx/mooWz7xSFDVtmjHJHwik7drxfkM3WNViibbsKXUqPsM2pYvk9d8aFkhBYSFHkDQwYZbV6aLAfb6nBE7VFsxNPoF?cluster=devnet
- What a purchase earns: https://explorer.solana.com/tx/5uhrrgw2tKrVAeGaamnZzNURSN8F6gX7xsoPMWUWLC4jLz7Fxka4y76FQiuHKGfTQe3bFL3SSAwrKmWP3N5Va1dx?cluster=devnet

## Three more demo shops on devnet (Dec 29, 2026)

Set up with `node demo.mjs`. Low Brim keeps the coin it had. Coin launch with our rule, one link each:

- Wicklight Charts: https://explorer.solana.com/tx/2Qi1zooq1fxVo3T2YMeDz2TDrewLprsrs2DbLXsZ77rYfqtyMs3VyCHbRsKS7G6hn2NMMweeLBWV8whLFMAmD9f6?cluster=devnet
- Slow Kettle: https://explorer.solana.com/tx/2RGmCkV26M8oK3wHpLKMLAoQycWrJG4Kw5HVT6NWsBUG9WsZqm3jihqnD7tEPtprXqcEgRUD5e7BPeC2xJhRdQJG?cluster=devnet
- Respawn Counter: https://explorer.solana.com/tx/4ogu5BMEEPB9wEmZnJP64bhaNK2HLAW73SkP9bitQMFKJMeknB1MpbTvHX8rsCz29CKAfH7HTUvGtC5BJi3tgeRX?cluster=devnet

## Experiment: a checkout the buyer signs alone (Dec 29, 2026)

Local simulator only. Nothing was deployed, and the normal build of `rewards_pot.c` is byte for byte what it was before.

The experiment is behind `-DPOOL_CHECKOUT` (`build/gular_rewards_checkout.so`). The shop names a Meteora DAMM v2 pool of stock and payment token once. After that a purchase needs only the buyer: 97.6% goes to the shop, 2.4% buys stock through that pool into the safety pot, and the usual claim delivers the coin in the same transaction. Run `code/t041.mjs`. It passes 28 checks, and the 218 earlier checks in t029 (pot) and t035 to t040b pass on both builds.

- One purchase: 635 bytes, 35 accounts, about 95,000 compute units, 4 of 5 calls deep. It needs a lookup table.
- A failed step (too little stock, delivery refused, wrong pool, not enough money, no signature) leaves every balance and record as it was.
- Shop paying itself $1,000 and selling everything back: down $4.18. With 10, 30 or 60 customers buying after it: down $2.10, $0.68 and $0.64. Customers still got at least what was put in.
- 30 buyers all swapping back, in either order: nobody got less than what was put in.
- Return inside the window: the buyer gets every dollar back. The shop gets test stock back, not cash, and has to bring the 2.4% itself.
- Pushing a $100,000 pool from $100 to $6.30 before buying: 2.4 times the stock with the cap, 16 times without it. Doing it cost about $1,078. Only the shop's chosen pool is accepted.
- The app would have to send a minimum stock amount with every purchase. Without one, a price jump cut a buyer's reward by about 30%.

Not tested: the lesson bonus and holder price on this path (not built), devnet, the app, and buyers at the same moment. The live rewards program has 55,128 bytes of room and this build is 61,584, so deploying it means extending the program first.
