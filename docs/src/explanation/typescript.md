# Why TypeScript in the browser

The goal was realtime editing in the browser with pixel-exact output. That
implies the renderer has to run there.

## Try the result

<div class="texgen-playground" data-samples="fills" data-texture="plasma">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    plasma: {
      frames: 6,
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "plasma", colour: [3, 6, 16], colour2: [44, 12, 56],
                           scale: 1.3, speed: 0.9 } } },
        { paint: { shape: { kind: "polygon", points: [[8, 8], [56, 8], [56, 56], [8, 56]] },
                   fill: { kind: "none" },
                   trim: [{ side: "in", size: 2, colour: [70, 4, 6] },
                          { side: "out", size: 2, colour: [8, 10, 64] }] } },
      ],
    },
  },
}
</script>
</div>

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

Nowhere, for editing. The editor is stateless: it reads the manifest text and
palette, applies edits with a TypeScript span editor (the same one Python has,
validated byte-for-byte), renders locally, and offers a download. The server is
only a convenient read-only host for the manifest, palette and golden; the
static bundle removes it entirely and editing still works.

The Python span editor and CLI remain the reference for scripts and CI.

## If WebAssembly ever wins

The interfaces are already right: a manifest in, `Uint8Array` frames out, plus a
palette table. A Rust implementation could replace `web/src/engine` behind the
same TypeScript API and be validated by the same golden files. The reason not to
do it today is cost, not architecture.

