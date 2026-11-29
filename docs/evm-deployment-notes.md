# Diana EVM deployment notes

Verified 2026-11-26 from the official sources:

- Official QoreChain EVM docs: https://github.com/qorechain/qorechain-core/blob/main/docs/EVM.md
  - Diana EVM chain ID: 9800 (`0x2648`).
  - EVM native precision is 18 decimals; the Cosmos bank denom is `uqor` with 6 decimals.
  - Diana EVM JSON-RPC is configured through the standard Ethereum namespaces.
- Official QoreChain EVM precompile docs: https://github.com/qorechain/qorechain-core/blob/main/docs/EVM_PRECOMPILES.md
  - Diana's current REST parameters report `0x0000000000000000000000000000000000000a01` active.
  - `pqcVerify(bytes pubkey, bytes signature, bytes message)` verifies ML-DSA-87.
- Official EVM helper package: https://www.npmjs.com/package/@qorechain/evm
  - Every EVM transaction requires a registered ML-DSA-87 key and a live authorization window.
  - The window is opened by a native-lane hybrid-signed `MsgOpenEVMWindow`.
  - `maxValue` is measured in `uqor` and covers transaction value plus maximum fees.
  - Opening the window advances the unified EVM nonce; the nonce must be read again before the EVM transaction.

Live preflight:

- REST reports `qorechain-diana`.
- JSON-RPC reports EVM chain ID `0x2648`.
- REST EVM params list `0x0a01`, `0x0a02`, and `0x0c01` as active.
- The supplied mnemonic derives native address `qor1nl5slez3qguklwu7jgyqdkvqdf6kmknaa3wyxf`.
- That account has `99630067 uqor` in the Cosmos bank balance.
- The same mnemonic derives EVM address `0xbDC3238CC54fFaC31766BaddceDF35da946DdD61`.
- The EVM balance is currently zero because the EVM authorization window has not yet been opened.
- The deployment estimate is 2,384,292 gas units.

No mnemonic or private key is stored in this notes file.
