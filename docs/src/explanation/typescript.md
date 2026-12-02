# Why TypeScript in the browser

The goal was realtime editing in the browser with pixel-exact output. That
implies the renderer has to run there.

## Options considered

| option | verdict |
| --- | --- |
| server-rendered PNGs | simple, but every colour change is a round trip; not realtime |
| WebAssembly (Rust/C++) | fast, but adds a Rust toolchain, a bindgen layer and a second build for a renderer that takes ~1 ms/frame |
| TypeScript port | one language for engine and UI, same data structures, direct canvas output |

At 64×64 (and even 256×256) the Python renderer is fast enough that the port's
job is fidelity, not speed. TypeScript gets there with no new toolchain, and it
runs in Node for validation, so the same code is checked in CI and shipped to
the browser.

## What "port" meant in practice

- One module per Python module, same function names, same defaults.
- Explicit parity helpers (`pyRound`, `rnd`, `seedOf`) instead of relying on
  language defaults.
- Golden hashes as the acceptance test, not screenshots.

The port is ~1,100 lines. It renders the 64-texture reference manifest (228
frames) in ~150 ms in Chrome, and a single-frame preview in a few
milliseconds.

## Where the server still belongs

Rendering moved to the browser; persistence did not. The server owns:

- reading and writing the manifest file,
- comment-preserving edits (a span parser in Python),
- validation before accepting an edit,
- the palette and golden as plain files.

A static export (`texgen bundle`) drops the server and keeps the renderer, which
is the proof that generation is fully client-side.

## If WebAssembly ever wins

The interfaces are already right: a manifest in, `Uint8Array` frames out, plus a
palette table. A Rust implementation could replace `web/src/engine` behind the
same TypeScript API and be validated by the same golden files. The reason not to
do it today is cost, not architecture.

