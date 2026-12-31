# source-demo

`screen-panel.idx` is a self-made 64×64 palette-index bitmap used to demo the
`source` op. It is frame 0 of the `panel` texture rendered from
[`../example.json5`](../example.json5) with `example-palette.256` (the
transparent index 255 was flattened to index 0 so the bitmap works as a
`screen`-blend overlay):

```sh
uv run texgen render manifests/example.json5 --out out
cp out/raw/panel.00.idx manifests/source-demo/screen-panel.idx
# then replace any 255 bytes with 0
```

It is original project content, released under the project's MIT-0 license.
