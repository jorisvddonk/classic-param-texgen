# Source editor

<div class="texgen-playground tg-solo" data-samples="general" data-texture="volcano">
<script type="text/plain" class="texgen-source">
{
  canvas: { width: 64, height: 64 },
  textures: {
    volcano: {
      frames: 8,
      seed: "editor-demo",
      ops: [
        { paint: { shape: { kind: "whole" },
                   fill: { kind: "rock", colour: [12, 8, 6],
                           colour2: [92, 52, 30], colour3: [240, 180, 60],
                           cells: 7, octaves: 4, roughness: .55 } } },
        { paint: { shape: { kind: "polygon",
                            points: [[10, 42], [22, 26], [34, 38], [46, 20],
                                     [58, 34], [56, 54], [32, 60], [14, 56]] },
                   fill: { kind: "lava", colour: [30, 6, 2],
                           colour2: [210, 60, 10], colour3: [255, 210, 90],
                           cells: 6, warp: .5, speed: .9 } } },
        { relief: { strength: 1.1, angle: 45 } },
        { cracks: { amount: .7, colour: [8, 4, 2], cells: 8 } },
        { glow: { radius: 2, amount: .7, colour: [255, 180, 50] } },
        { contrast: { amount: .35 } },
      ],
    },
  },
}
</script>
</div>
