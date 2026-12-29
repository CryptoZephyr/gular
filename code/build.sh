#!/bin/bash
# compiles the Gular programs to real Solana bytecode with stock clang
# LESSON_KEY: Gular's lesson public key, fixed inside the rewards program. OUT: where the files go (default build/)
set -e; cd "$(dirname "$0")"; OUT=${OUT:-build}; mkdir -p "$OUT"
[ -n "$LESSON_KEY" ] || { echo "set LESSON_KEY to Gular's lesson public key (run.sh and devnet.mjs do this for you)" >&2; exit 1; }
LESSON=$(python3 -I programs/lesson_key.py "$LESSON_KEY")
cc(){ clang --target=bpf -mcpu=v2 -O2 -Wall -Wno-unused-function -ffreestanding -fno-builtin -mllvm -bpf-stack-size=4096 $3 -c programs/$1.c -o "$OUT/$2.o"; python3 -I programs/link.py "$OUT/$2.o" "$OUT/$2.so"; }
cc evil_hook evil_hook; cc hook gular_hook; cc rewards gular_rewards; cc rewards_pot gular_rewards_pot "$LESSON"; cc rewards_pot gular_rewards_checkout "$LESSON -DPOOL_CHECKOUT"; cc hook gular_hook_nocheck -DALLOW_SELLABLE_ACCOUNTS
