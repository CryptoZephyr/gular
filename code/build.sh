#!/bin/bash
# compiles the two Gular programs to real Solana bytecode with stock clang
set -e; cd "$(dirname "$0")"; mkdir -p build
cc(){ clang --target=bpf -mcpu=v2 -O2 -Wall -Wno-unused-function -ffreestanding -fno-builtin -mllvm -bpf-stack-size=4096 $3 -c programs/$1.c -o build/$2.o; python3 -I programs/link.py build/$2.o build/$2.so; }
cc evil_hook evil_hook; cc hook gular_hook; cc rewards gular_rewards; cc rewards_pot gular_rewards_pot; cc hook gular_hook_nocheck -DALLOW_SELLABLE_ACCOUNTS
