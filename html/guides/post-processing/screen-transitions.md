Screen transitions hide or reveal the scene, for example when loading a level or going back to a menu. Here, every transition is a **visibility mask**: a value between `0` and `1` for each pixel that is multiplied with the final color.

```text
 tone-mapped scene  x  mask  -->  transitioned scene  -->  UI overlay  -->  screen
                       1 = visible
                       0 = black
```

These are transitions **to black**. A crossfade between two different scenes would need both images rendered at the same time.

## Kind and Progress

The effect is controlled by two values:

- **kind:** which mask to use (`None`, `Fade`, `Wipe`, `Iris`, `Dissolve`).
- **progress:** `0.0` = fully visible, `1.0` = fully hidden.

The application animates the progress over time. For example:

```text
 every frame:
     elapsed += delta_time
     progress = clamp(elapsed / duration, 0.0, 1.0)

 to reveal instead of hide, use: 1.0 - progress
```

In the shader, the mask is applied after tone mapping:

```glsl
uniform int kind;
uniform float progress;

float transition_mask(vec2 uv, float progress, int kind) {
    if (kind == 0) return 1.0; // None

    float p = clamp(progress, 0.0, 1.0);

    // Exact endpoints, even for masks with soft edges.
    if (p <= 0.0) return 1.0;
    if (p >= 1.0) return 0.0;

    // ... one case per kind, see below
}

color *= transition_mask(uv, progress, kind);
```

The early returns at `0` and `1` matter. Without them, soft edges can leave a few gray pixels on screen when the transition should be complete.

## The Threshold Trick

All the masks except fade work the same way. Each one defines a **field**, a value between `0` and `1` for every pixel. As progress increases, a threshold moves through the field, and everything below it disappears.

```text
 field value of each pixel (wipe uses uv.x):

  0.0 0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1.0
   .   .   .   .   :   #   #   #   #   #   #     progress = 0.45
                  ^ threshold (soft edge)

 . = hidden   : = edge   # = visible
```

A `smoothstep` around the threshold gives a soft edge instead of a jagged one:

```glsl
float threshold_visibility(float field, float progress, float softness) {
    // Move the threshold slightly past [0, 1] so the
    // soft edge fully enters and leaves the screen.
    float threshold = mix(-softness, 1.0 + softness, progress);
    return smoothstep(threshold - softness, threshold + softness, field);
}
```

To make a new transition, you only need a new field.

## Fade

The simplest one: the whole screen gets darker at the same rate.

```glsl
case 1: return 1.0 - p;
```

```text
 p = 0.0         p = 0.5         p = 1.0
 ##########      ::::::::::      ..........
 ##########      ::::::::::      ..........
 ##########      ::::::::::      ..........
```

## Left-to-Right Wipe

The field is the horizontal UV coordinate, so the left side disappears first.

```glsl
case 2: return threshold_visibility(uv.x, p, 0.025);
```

```text
 p = 0.25        p = 0.5         p = 0.75
 ..:#######      ....:#####      ......:###
 ..:#######      ....:#####      ......:###
 ..:#######      ....:#####      ......:###
```

## Iris Close

The field is the distance from the center, so the screen closes in a circle. Two details:

- UVs go from `0` to `1` on both axes, but the screen is wider than tall. Multiplying `x` by the aspect ratio keeps the circle round instead of oval.
- The distance is divided by the distance to the corner, so the circle starts fully outside the screen.

```glsl
case 3: {
    vec2 size = vec2(textureSize(scene, 0));
    vec2 aspect = vec2(size.x / size.y, 1.0);
    vec2 centered = (uv - 0.5) * aspect;

    float max_radius = length(0.5 * aspect); // center to corner
    float radius = length(centered) / max_radius;

    // 1 - radius: the edges have the lowest values, so they disappear first.
    return threshold_visibility(1.0 - radius, p, 0.025);
}
```

```text
 p = 0.25            p = 0.5             p = 0.75
 ..:##########:..    ......:##:......    ................
 :##############:    ....:######:....    .......::.......
 ################    ....:######:....    ......:##:......
 :##############:    ....:######:....    .......::.......
 ..:##########:..    ......:##:......    ................
```

## Block-Noise Dissolve

The field is random noise, so the screen disappears in a scattered pattern. The noise is computed per 8×8 pixel block to give it a chunky look:

```glsl
float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

case 4: {
    vec2 pixel = uv * vec2(textureSize(scene, 0));
    vec2 cell = floor(pixel / 8.0);           // 8x8 pixel blocks
    float noise = hash21(cell);

    return threshold_visibility(noise, p, 0.06);
}
```

```text
 p = 0.25            p = 0.5             p = 0.75
 ##..########..##    ##....##..##....    ......##........
 ######..########    ..##....####..##    ..........##....
 ####..######..##    ####..##....##..    ....##..........
```

The noise must be **stable**: it depends only on the block position, never on time. If the noise changed every frame, blocks would flicker on and off instead of disappearing one by one.

## Why the UI Stays Visible

The UI is drawn **after** the transition, so it isn't affected by the mask. That's usually what you want: a loading indicator or a menu can stay on top of the black screen. If the UI should fade too, apply the mask after drawing it.

## Try It

The transitions are implemented but not exposed in the demo UI. To try them, set the effect kind in the renderer settings and update the progress every frame from the application code.

**Watch out:** Soft mask edges can leave residual pixels at the endpoints unless fully visible and fully hidden states are handled explicitly. That's what the early returns at `p <= 0` and `p >= 1` are for.

## Source Walkthrough

- [post-process.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/post-process.frag): `threshold_visibility` and `transition_mask`.
- [Renderer interface](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/renderer): effect parameters.
