// what a dishonest upgrade could look like: a hook that refuses every transfer
#include "sol.h"
u64 entrypoint(u8*in){ FAIL(8666); }
