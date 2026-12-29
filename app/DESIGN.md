# Gular design system

Short on purpose. Tokens live at the top of `app/globals.css`.

## The problem in one line

Shop rewards are points that only the shop can value. Gular puts real stock behind them, and you can take the stock out.

## Who looks, and what they get in a few seconds

- A first-time visitor on a phone: a launchpad where shops launch a coin backed by stock, customers earn it, and nobody can buy it.
- A judge with no wallet: "Try it" makes one in the browser, and every action has a devnet link.

## Identity

A gular pouch is the throat pouch a seabird keeps its catch in. A Gular coin works the same way: what the shop puts in for you stays there until you take it out. The look is a shallow sea with one red pouch.

## Signature object: the Pouch

A drawn pouch that fills with stock. It is the reward after a purchase and the main thing on My coins. Its fill is a reading of the chain, never decoration. The number beside it says how much test stock is inside.

The logo is its own drawing: a bag shaped like a G with a gold coin in it (#FBA301), cream on dark and Deep on light. The tab icon puts the cream bag on a Deep tile. The header and footer use the cream bag with no tile (`app/components/Mark.js`).

## Colour, 60/30/10

| Token | Hex | Share | Use |
| --- | --- | --- | --- |
| Tide | #D9EBE5 | 60% | Page background |
| Deep | #0B3A39 | 30% | Header, pouch panels, text |
| Pouch | #B52D16 | 10% | The one primary action, the pouch mark, the live point on a chart |
| Foam | #F4FBF8 | | Cards and inputs |
| Kelp | #3F6461 | | Secondary text |
| Coral | #FF8A6B | | The accent on Deep |
| Sunk | #C3DDD5 | | Quiet fills and dividers |
| Edge | #4F7D77 | | Borders on controls |
| Amber | #8A5300 | | Waiting states only |

Measured contrast (WCAG 2.1):

| Pair | Ratio |
| --- | --- |
| Deep on Tide / Foam | 10.11 / 11.92 |
| Kelp on Tide / Foam | 5.29 / 6.24 |
| Pouch on Tide / Foam | 5.06 / 5.97 |
| Foam on Pouch (button text) | 5.97 |
| Coral on Deep | 5.42 |
| Amber on Tide / Foam | 5.11 / 6.03 |
| Edge on Tide / Foam (control border) | 3.74 / 4.41 |

## Type

Bricolage Grotesque for headings and numbers, Figtree for text. Both OFL, served by the site itself. Numbers use tabular figures.

## Layout

Phone first, one column, 640 px at most. 16 px side margin and an 8 px grid. Cards are Foam with a 16 px radius and no shadow. Controls are 48 px tall with a 12 px radius.

## Every screen stands alone

The first real success is: a visitor with no wallet buys something, sees test stock put in for them, and takes it out. Each screen opens by saying what it is and what to do there. Shop, My coins and Home show the three steps of that loop, with where the visitor is, read from the chain.

## States

Loading shows a block in the shape of what is coming. "Couldn't load" never looks like "you have nothing". An error says what failed, what is still safe and what to press. A success stays on the page, links to its devnet record and names the next step. Receipts are kept in the browser and labelled that way.

## Activity on Home

Four numbers under the first buttons (test volume, purchases, wallets given test money, stock the shops put in), each with its last 24 hours, and a short list of the newest actions after the three steps. Every number is read from devnet. It says it is test money and that our own testing is counted. A failed read shows as a failed read, never as zero.

## Footer

Links are grouped: the name with one line, then Product, Learn and Legal, two columns on a phone. Home opens its footer with "Earn it. You can't buy it." and closes it with the name as wide as the screen. Other pages show the grouped links only.

## Rules

- One primary button per card.
- Test money is always called test: test stock, test USDC, test price.
- Every transaction gets a "See it on devnet" link.
- Status is a word, not only a colour.
- Motion only when something real happened, such as the pouch filling. All of it stops under reduced motion.
- Plain sentences. No exclamation marks, no emoji, no em dashes.
- No gradients, glow, glass, drop shadows, icon grids or trading charts.
