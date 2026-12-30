"""Manifest -> frames. Deterministic: same manifest and seed, same bytes."""

from __future__ import annotations

import json
from dataclasses import dataclass, field as dataclass_field
from pathlib import Path

from . import borders, content, effects, fills, masks as mask_ops, shapes, trims, tweens
from .field import Field, dilate, seed_of
from .model import (Alpha, AlphaOp, BevelOp, BevelTilesOp, GridTilesOp, HexTilesOp, BlurOp, ContrastOp, DitherOp,
                    DuotoneOp, EdgesOp, EmbossOp, GlowOp, GrainOp, LinesOp,
                    Manifest, PaintOp, SharpenOp, Shape, Texture, TintOp,
                    VignetteOp, ShadeOp, WarpOp, ReliefOp, StriateOp,
                    RaysOp, ScanlinesOp, GlitchOp, ShadowOp, FeatherOp,
                    StarfieldOp, BezelOp, SoftenOp,
                    SourceOp, ReferenceOp, CracksOp, VeinsOp, ErodeOp,
                    OxideOp, SpeckleOp, FacetOp, ShotsOp, ImpactOp, ScratchesOp,
                    StainsOp, BloodOp, TileOp, PaletteShiftOp, PaletteRampOp,
                    RivetsOp, GreebleOp, ExplosionOp, SparkOp)
from .palette import ColourTable


@dataclass
class Rendered:
    name: str
    width: int
    height: int
    frames: list[bytes] = dataclass_field(default_factory=list)
    alpha_index: int | None = None
    masks: dict[str, list[bytes]] = dataclass_field(default_factory=dict)
    # text metadata embedded in PNG output (generator + texture source)
    metadata: dict[str, str] = dataclass_field(default_factory=dict)

    def png(self, frame: int = 0, table: ColourTable | None = None,
            metadata: bool = True) -> bytes:
        from .preview import frames_to_png
        return frames_to_png(self, frame, table, metadata=metadata)


def _source_metadata(texture: Texture) -> dict[str, str]:
    """Generator identity and the texture's source, for PNG text chunks."""
    from . import __version__
    source = json.dumps(texture.model_dump(exclude_defaults=True),
                        separators=(",", ":"), ensure_ascii=True)
    return {
        "Generator": "classic-param-texgen",
        "GeneratorVersion": __version__,
        "Software": f"classic-param-texgen {__version__}",
        "Texture": texture.name,
        "TextureSource": source,
    }


def quantise(field: Field, table: ColourTable, exclude: int | None = None) -> bytes:
    out = bytearray(field.width * field.height)
    for index, rgb in enumerate(field.rgb):
        out[index] = table.nearest(rgb, exclude=exclude)
    return bytes(out)


def _transparency_mask(layer: Field, spec, width: int,
                       height: int) -> list[float]:
    """1.0 for pixels the paint op keys out, 0.0 for composited pixels."""
    values = [0.0] * (width * height)
    for index, rgb in enumerate(layer.rgb):
        if rgb[0] < 0:
            continue
        if fills.is_transparent(rgb, spec):
            values[index] = 1.0
    return values


def _published_mask(layer: Field, spec, width: int,
                    height: int) -> list[float]:
    """Named-mask weights: keyed-out pixels or composited opaque pixels."""
    values = [0.0] * (width * height)
    opaque = spec.publish == "opaque"
    for index, rgb in enumerate(layer.rgb):
        if rgb[0] < 0:
            continue
        keyed = fills.is_transparent(rgb, spec)
        if keyed != opaque:
            values[index] = 1.0
    return values


def _effective_ops(texture: Texture, frame: int):
    """The op list a texture actually uses for one frame."""
    ops = texture.frame_ops.get(frame)
    if ops is not None:
        return list(ops)
    ops = list(texture.ops)
    for index, replacement in texture.frame_patches.get(frame, {}).items():
        if 0 <= index < len(ops):
            ops[index] = replacement
    return ops


def _expand_references(ops, texture: Texture, manifest: Manifest | None,
                       frame: int, stack: tuple[str, ...]):
    """Splice referenced textures' effective definitions into this op list."""
    out = []
    for op in ops:
        if not isinstance(op, ReferenceOp):
            out.append(op)
            continue
        if manifest is None:
            raise ValueError(
                f"reference {op.reference!r} needs a manifest context")
        source = manifest.textures.get(op.reference)
        if source is None:
            raise ValueError(f"unknown reference {op.reference!r}")
        if op.reference in stack:
            chain = " -> ".join((*stack, op.reference))
            raise ValueError(f"reference cycle: {chain}")
        if source.animate:
            source = source.model_copy(deep=True)
            tweens.apply(source, frame)
        out.extend(_expand_references(
            _effective_ops(source, frame), source, manifest, frame,
            (*stack, op.reference)))
    return out


def _paint_footprint(mask: bytearray, paint, width: int,
                     height: int) -> bytearray:
    """Every pixel a paint op can touch: shape plus border and outward trims."""
    touched = mask
    border = paint.border
    if border is not None:
        border_width = max(0, border.width)
        if border_width > 0 and border.style != "none":
            outer = dilate(mask, width, height, border_width)
            if border.clip is not None:
                cx0, cy0, cx1, cy1 = border.clip
                for y in range(height):
                    base = y * width
                    for x in range(width):
                        if outer[base + x] and not (
                                cx0 <= x < cx1 and cy0 <= y < cy1):
                            outer[base + x] = 0
            touched = bytearray(
                1 if touched[i] or outer[i] else 0 for i in range(len(touched)))
    max_out = max((max(0, int(trim.size)) for trim in paint.trim
                   if trim.side == "out"), default=0)
    if max_out > 0:
        outer = dilate(mask, width, height, max_out)
        touched = bytearray(
            1 if touched[i] or outer[i] else 0 for i in range(len(touched)))
    return touched


def _resolve_named_mask(name: str, current_masks: dict[str, list[float]],
                        manifest: Manifest | None, width: int,
                        height: int,
                        previous_mask: bytearray | None = None) -> list[float]:
    if name == "@previous":
        if previous_mask is None:
            raise ValueError(
                "no previous paint shape for mask '@previous'")
        return [float(value) for value in previous_mask]
    ref = current_masks.get(name)
    if ref is not None:
        return ref
    if manifest is not None and name in manifest.masks:
        bits = shapes.mask_of(
            width, height, Shape(kind="mask", ref=name), manifest)
        ref = [float(value) for value in bits]
        current_masks[name] = ref
        return ref
    raise ValueError(f"unknown mask {name!r}")


def render_texture(texture: Texture, table: ColourTable,
                   manifest: Manifest | None = None) -> Rendered:
    width = texture.width or 64
    height = texture.height or 64
    seed = seed_of(texture.seed or texture.name)
    result = Rendered(name=texture.name, width=width, height=height,
                      alpha_index=texture.alpha_index,
                      metadata=_source_metadata(texture))
    tile_cuts: dict[int, tuple[int, int]] = {}
    stable_masks: dict[str, list[float]] = {}
    stable_published: dict[str, list[float]] = {}
    for frame in range(texture.frames):
        tex = texture.model_copy(deep=True) if texture.animate else texture
        if tex.animate:
            tweens.apply(tex, frame)
        field = Field(width, height)
        current_masks: dict[str, list[float]] = {}
        last_paint_mask: bytearray | None = None
        alpha_specs: list[tuple[Alpha, list[float] | None]] = []
        palette_specs = []
        ramp_specs = []
        ops = _expand_references(_effective_ops(tex, frame), tex, manifest,
                                 frame, (texture.name,))
        for op_index, op in enumerate(ops):
            if isinstance(op, PaintOp):
                paint = op.paint
                mask = shapes.mask_of(width, height, paint.shape, manifest)
                box = None
                if paint.clip is not None:
                    clip = shapes.mask_of(width, height, paint.clip, manifest)
                    mask = bytearray(a if b else 0 for a, b in zip(mask, clip))
                    # a clip is also the box content is laid out in, so text
                    # centres on the declared rectangle, not on the mask bbox
                    box = shapes.bbox(clip, width, height)
                if paint.mask is not None:
                    ref = _resolve_named_mask(
                        paint.mask, current_masks, manifest, width, height,
                        last_paint_mask)
                    for index, value in enumerate(mask):
                        if not value:
                            continue
                        on = ref[index] > 0.5
                        if paint.mask_invert:
                            on = not on
                        if not on:
                            mask[index] = 0
                footprint = _paint_footprint(mask, paint, width, height)
                last_paint_mask = footprint
                if op.name:
                    current_masks[op.name] = [
                        float(value) for value in footprint]
                if box is None:
                    box = shapes.bbox(mask, width, height)
                if box[2] <= box[0]:
                    continue
                layer = None
                target = field
                if paint.transparent is not None:
                    # Paint the op into its own buffer first; untouched
                    # pixels stay at -1 so borders and content can extend
                    # past the shape mask without covering the background.
                    layer = Field(width, height)
                    layer.rgb = [[-1, -1, -1] for _ in range(width * height)]
                    target = layer
                fills.paint(target, mask, paint.fill, box, seed, frame,
                            tex.frames, table)
                if paint.border is not None:
                    borders.paint(target, mask, paint.border, box)
                if paint.trim:
                    trims.paint(target, mask, paint.trim, frame,
                                tex.frames)
                if paint.content is not None and paint.content.kind != "none":
                    with target.clipped(mask):
                        content.paint(target, paint.content, box, frame,
                                      tex.frames, seed,
                                      manifest.fonts if manifest else {})
                if layer is not None:
                    key = paint.transparent
                    name = key.as_
                    stable = key.sample == "first" and name is not None
                    if stable:
                        if frame == 0 or name not in stable_masks:
                            weights = _transparency_mask(layer, key,
                                                         width, height)
                            stable_masks[name] = weights
                            stable_published[name] = _published_mask(
                                layer, key, width, height)
                        else:
                            weights = stable_masks[name]
                        if name is not None:
                            current_masks[name] = stable_published[name]
                    else:
                        weights = _transparency_mask(layer, key,
                                                     width, height)
                        if name is not None:
                            current_masks[name] = _published_mask(
                                layer, key, width, height)
                    for index, rgb in enumerate(layer.rgb):
                        if rgb[0] < 0 or weights[index] > 0.5:
                            continue
                        field.rgb[index] = rgb
            elif isinstance(op, BevelOp):
                effects.bevel(field, op.bevel)
            elif isinstance(op, BevelTilesOp):
                weights = None
                if op.bevelTiles.mask is not None:
                    ref = _resolve_named_mask(
                        op.bevelTiles.mask, current_masks, manifest,
                        width, height, last_paint_mask)
                    weights = mask_ops.prepare(
                        ref, width, height, op.bevelTiles.grow,
                        op.bevelTiles.feather, op.bevelTiles.infill,
                        op.bevelTiles.outfill)
                effects.bevel_tiles(field, op.bevelTiles, weights)
            elif isinstance(op, GridTilesOp):
                effects.grid_tiles(field, op.gridTiles)
            elif isinstance(op, HexTilesOp):
                effects.hex_tiles(field, op.hexTiles)
            elif isinstance(op, LinesOp):
                effects.lines(field, op.lines, tex.guides)
            elif isinstance(op, GrainOp):
                effects.grain(field, op.grain, seed)
            elif isinstance(op, BlurOp):
                weights = None
                if op.blur.mask is not None:
                    ref = _resolve_named_mask(
                        op.blur.mask, current_masks, manifest, width, height,
                        last_paint_mask)
                    weights = mask_ops.prepare(
                        ref, width, height, op.blur.grow, op.blur.feather,
                        op.blur.infill, op.blur.outfill)
                effects.blur(field, op.blur, weights)
            elif isinstance(op, SharpenOp):
                effects.sharpen(field, op.sharpen)
            elif isinstance(op, TintOp):
                effects.tint(field, op.tint)
            elif isinstance(op, DuotoneOp):
                effects.duotone(field, op.duotone)
            elif isinstance(op, ContrastOp):
                effects.contrast(field, op.contrast)
            elif isinstance(op, EmbossOp):
                effects.emboss(field, op.emboss)
            elif isinstance(op, EdgesOp):
                effects.edges(field, op.edges)
            elif isinstance(op, DitherOp):
                effects.dither(field, op.dither)
            elif isinstance(op, VignetteOp):
                effects.vignette(field, op.vignette)
            elif isinstance(op, ShadeOp):
                effects.shade(field, op.shade)
            elif isinstance(op, GlowOp):
                weights = None
                if op.glow.mask is not None:
                    ref = _resolve_named_mask(
                        op.glow.mask, current_masks, manifest, width, height,
                        last_paint_mask)
                    weights = mask_ops.prepare(
                        ref, width, height, op.glow.grow, op.glow.feather,
                        op.glow.infill, op.glow.outfill)
                effects.glow(field, op.glow, weights)
            elif isinstance(op, WarpOp):
                effects.warp(field, op.warp)
            elif isinstance(op, ReliefOp):
                effects.relief(field, op.relief)
            elif isinstance(op, StriateOp):
                effects.striate(field, op.striate, seed)
            elif isinstance(op, RaysOp):
                effects.rays(field, op.rays)
            elif isinstance(op, ScanlinesOp):
                effects.scanlines(field, op.scanlines)
            elif isinstance(op, GlitchOp):
                effects.glitch(field, op.glitch)
            elif isinstance(op, ShadowOp):
                shadow_mask = shapes.mask_of(width, height, op.shadow.shape,
                                             manifest)
                effects.shadow(field, op.shadow, shadow_mask)
            elif isinstance(op, FeatherOp):
                feather_mask = shapes.mask_of(width, height, op.feather.shape,
                                              manifest)
                effects.feather(field, op.feather, feather_mask)
            elif isinstance(op, StarfieldOp):
                effects.starfield(field, op.starfield)
            elif isinstance(op, BezelOp):
                effects.bezel(field, op.bezel)
            elif isinstance(op, SoftenOp):
                effects.soften(field, op.soften)
            elif isinstance(op, SourceOp):
                src = op.source
                root = Path(__file__).resolve().parents[2]
                candidates = [Path(src.file), Path.cwd() / src.file,
                              root / src.file,
                              root / "manifests" / src.file]
                path = next((p for p in candidates if p.exists()), None)
                if path is None:
                    raise ValueError(f"source not found: {src.file}")
                raw = path.read_bytes()
                for sy in range(src.height):
                    for sx in range(src.width):
                        at = sy * src.width + sx
                        if at >= len(raw):
                            break
                        tx = sx + src.offset_x
                        ty = sy + src.offset_y
                        if src.wrap:
                            tx %= width
                            ty %= height
                        if 0 <= tx < width and 0 <= ty < height:
                            src_rgb = table.to_rgb(raw[at])
                            if src.blend == "screen":
                                dst = field.rgb[ty * width + tx]
                                field.rgb[ty * width + tx] = [
                                    max(0.0, min(255.0,
                                        255.0 - (255.0 - dst[c])
                                        * (255.0 - src_rgb[c]) / 255.0))
                                    for c in range(3)]
                            else:
                                field.rgb[ty * width + tx] = list(src_rgb)
            elif isinstance(op, CracksOp):
                effects.cracks(field, op.cracks)
            elif isinstance(op, VeinsOp):
                effects.veins(field, op.veins)
            elif isinstance(op, ErodeOp):
                effects.erode(field, op.erode)
            elif isinstance(op, OxideOp):
                effects.oxide(field, op.oxide)
            elif isinstance(op, SpeckleOp):
                effects.speckle(field, op.speckle)
            elif isinstance(op, FacetOp):
                effects.facet(field, op.facet)
            elif isinstance(op, ShotsOp):
                effects.shots(field, op.shots)
            elif isinstance(op, ImpactOp):
                effects.impact(field, op.impact)
            elif isinstance(op, ScratchesOp):
                effects.scratches(field, op.scratches)
            elif isinstance(op, StainsOp):
                effects.stains(field, op.stains)
            elif isinstance(op, BloodOp):
                effects.blood(field, op.blood)
            elif isinstance(op, TileOp):
                tile_cuts[op_index] = effects.tile(
                    field, op.tile, tile_cuts.get(op_index))
            elif isinstance(op, PaletteShiftOp):
                palette_specs.append(op.paletteShift)
            elif isinstance(op, RivetsOp):
                effects.rivets(field, op.rivets)
            elif isinstance(op, GreebleOp):
                effects.greeble(field, op.greeble)
            elif isinstance(op, ExplosionOp):
                effects.explosion(field, op.explosion, frame, tex.frames, seed)
            elif isinstance(op, SparkOp):
                effects.spark(field, op.spark, frame, tex.frames, seed)
            elif isinstance(op, PaletteRampOp):
                ramp_specs.append(op.paletteRamp)
            elif isinstance(op, AlphaOp):
                alpha_mask = None
                if op.alpha.mask is not None:
                    alpha_mask = _resolve_named_mask(
                        op.alpha.mask, current_masks, manifest, width, height,
                        last_paint_mask)
                alpha_specs.append((op.alpha, alpha_mask))
        has_fx_alpha = any(field.alpha)
        exclude = texture.alpha_index
        alpha_key = texture.alpha_index
        if alpha_specs:
            # the last alpha op still selects the quantisation key; every
            # alpha op's rects/mask are unioned rather than replacing earlier
            # alpha layers
            exclude = alpha_specs[-1][0].index
            alpha_key = alpha_specs[-1][0].index
        elif has_fx_alpha and exclude is None:
            exclude = 255
            alpha_key = 255
        for spec in ramp_specs:
            effects.palette_ramp(field, spec, table)
        indices = bytearray(quantise(field, table, exclude))
        for spec in palette_specs:
            effects.palette_shift(indices, spec, frame, width, height)
        for spec, alpha_mask in alpha_specs:
            effects.alpha(indices, spec, width, alpha_mask)
        if has_fx_alpha:
            key = 255 if alpha_key is None else alpha_key
            for index, flag in enumerate(field.alpha):
                if flag:
                    indices[index] = key
        for name, weights in current_masks.items():
            bitmap = bytes(255 if value > 0.5 else 0 for value in weights)
            result.masks.setdefault(name, []).append(bitmap)
        result.frames.append(bytes(indices))
    return result


def render(manifest: Manifest, table: ColourTable | None = None) -> dict[str, Rendered]:
    table = table or ColourTable([(0, 0, 0)] * 256)
    result = {name: render_texture(texture, table, manifest)
              for name, texture in manifest.textures.items()
              if not texture.virtual}
    for rendered in result.values():
        if manifest.name:
            rendered.metadata["Manifest"] = manifest.name
        if manifest.palette is not None:
            rendered.metadata["Palette"] = (f"{manifest.palette.file} "
                                            f"({manifest.palette.bits} bits)")
    return result
