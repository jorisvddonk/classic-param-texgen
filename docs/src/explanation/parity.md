# How parity is guaranteed

There are two implementations of the renderer. "It looks the same" is not the
standard; the standard is **the same bytes**.

## The golden file

`manifests/<name>.golden.json` holds SHA-256 for every frame and for each
texture's concatenated frames, produced by the Python renderer
(`tools/render_hashes.py`).

Three checks use it:

| check | runs | covers |
| --- | --- | --- |
| `pytest` | Python vs golden | the golden itself is current |
| `npm run validate` | TypeScript vs golden | the port, in Node |
| editor verify tab | TypeScript vs golden | the port, in the browser |

Per-frame hashes mean a failure names `texture.frame`; the texture hash catches
reordering or a changed frame count.

## The differences that matter

Porting Python to JavaScript is not mechanical. Four things had to be
reproduced exactly:

### Rounding

Python's `round()` is round-half-to-even; JavaScript's `Math.round()` is
half-up. Every colour write goes through a clamp that rounds, so a single
`.5` value would drift one level. `pyRound` implements the Python rule.

### The RNG

`rnd(seed, i)` in Python is integer arithmetic masked to 32 bits:

```
x = (seed*1103515245 + i*2654435761 + 0x9E3779B9) & 0xFFFFFFFF
x ^= x >> 15;  x = (x*2246822519) & 0xFFFFFFFF;  x ^= x >> 13
return (x & 0xFFFFFF) / 16777215
```

In JS, `Math.imul` plus `>>> 0` reproduces the low 32 bits without precision
loss. Using ordinary multiplication overflows the 53-bit float mantissa and
changes results.

### Seeding

`zlib.crc32(name)` seeds every texture. `seedOf` implements CRC-32 over the
latin-1 bytes so both languages derive the same seed.

### Profile registration

Fill profiles store positions as fractions of the **canvas height**, and
interpolate with `y / height`. Using the shape's local height would shift
ribbing by a pixel depending on where the shape sits.

## Floating-point trigonometry

`Math.sin` and `math.sin` may differ by an ulp. In this renderer the results are
rounded to palette entries, and the golden check passes for all 228 frames of
the reference manifest — the disagreements would have to land exactly on a
rounding boundary to show up. If a future content kind is sensitive to that, add
a fixture and decide the canonical implementation before shipping it.

## Keeping the golden honest

`tests/test_golden.py` re-renders the committed manifests and compares the
hashes. If the Python engine changes, that test fails before the browser starts
reporting phantom mismatches. Regenerate the golden only when the change is
intended, then re-run the TypeScript check.

