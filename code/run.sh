#!/bin/bash
# One command: installs the test packages once, compiles the programs with a throwaway lesson key, runs every spike locally.
# The first run downloads Meteora's two programs (see inputs.mjs). Nothing touches devnet or mainnet. Needs node 20+, python3 and clang.
cd "$(dirname "$0")"; [ -d node_modules ] || npm ci --ignore-scripts --no-audit --no-fund || exit 1
command -v clang >/dev/null || { echo "clang is needed to build the programs"; exit 1; }
node inputs.mjs || exit 1
LESSON_KEY=$(node testkey.mjs) bash build.sh || exit 1
mkdir -p out; for t in t028 t029 t030 t031 t032 t033 t034 t035 t036 t036b t037 t038 t038b t039 t039b t040 t040b t041 extras; do node $t.mjs >out/$t.txt 2>&1 & done; POT=1 node t029.mjs >out/t029_pot.txt 2>&1 & wait
sed -i '/bigint: Failed to load bindings/d' out/*.txt; cat out/t0*.txt out/extras.txt
echo; echo "passed: $(cat out/*.txt | grep -c '^ok ')   failed: $(cat out/*.txt | grep -c '^BAD ')   info: $(cat out/*.txt | grep -c '^INFO ')   crashed: $(grep -lE '^Error|^    at ' out/*.txt | wc -l)"
