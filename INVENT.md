# Can Gular launch with Meteora Invent? (Dec 27, 2026)

Verdict: yes. Invent's own create-config and create-pool code (repo commit bdc994c, unedited) made a working Gular launch in the local simulator, with our transfer hook, a stock as the quote token and the curve that never fills.

- Use Invent for launch setup only, in config mode 5 (custom prices): prices 1, 1.25, 1.25125 with weights 1 and 211000, tokenType 1, transferHookProgram on both the config and the pool.
- One step is missing in Invent: setting our own rules on the coin (587 bytes). It comes right after pool creation.
- The gap between the two is safe: an outsider's buy was refused, and a stranger could not set the rules first because the coin's key has to sign.
- The size of the ramp comes from the coin supply in Invent, so a small shop needs a small supply.
- Invent does not cover checkout, rewards, the safety pot, lessons or refunds. Those stay ours. Its site template is a trading app, so skip it.

Not tested: Invent's command line itself with a wallet on devnet, image and metadata upload, and the older program file limits in RESULTS.md apply here too.

Rerun: `INVENT_DIR=<clone of MeteoraAg/meteora-invent> node tinvent.mjs` in `code/`.
