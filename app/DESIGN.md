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

A drawn pouch that fills with stock. It is the logo, the reward after a purchase and the main thing on My coins. Its fill is a reading of the chain, never decoration. The number beside it says how much test stock is inside.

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

## Footer

Home ends with the one big moment: a full width Deep panel with the pouch mark, "Earn it. You can't buy it.", the two ways in, links to every page, the test money notice and the name set as wide as the screen. Every other page ends with a short Deep footer that keeps the name, the links and the notice.

## Rules

- One primary button per card.
- Test money is always called test: test stock, test USDC, test price.
- Every transaction gets a "See it on devnet" link.
- Status is a word, not only a colour.
- Motion only when something real happened, such as the pouch filling. All of it stops under reduced motion.
- Plain sentences. No exclamation marks, no emoji, no em dashes.
- No gradients, glow, glass, drop shadows, icon grids or trading charts.
