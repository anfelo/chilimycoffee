Bloom imitates what happens in real lenses and eyes: very bright light bleeds into its surroundings. The goal is a soft glow around **bright areas only**, not a blur of the whole scene.

## Inputs and Passes

Bloom needs the HDR scene from the [previous page](/guides/post-processing/hdr-tone-mapping). It works in three steps:

```text
                        half resolution
                 .-------------------------------------.
 HDR scene ----> | bright-pass --> blur H --> blur V  | ----.
     |           '-------------------------------------'     |
     |                                                       v
     '-------------------------------------------------> scene + bloom * strength
                                                              |
                                                              v
                                                        tone mapping
```

1. **Bright-pass:** keep only the pixels brighter than a threshold.
2. **Blur:** spread those bright pixels out with a Gaussian blur.
3. **Composite:** add the blurred result back on top of the scene.

The bright and blurred images are half resolution. A glow is soft anyway, so this costs a quarter of the pixels with almost no visible difference.

## Bright-Pass Extraction

First we decide how "bright" a pixel is. Here we use the largest channel, so a pure red light counts as bright too:

```glsl
float brightness = max(color.r, max(color.g, color.b));
```

A hard cut (`brightness > threshold ? color : 0`) makes glow pop in and out as the camera moves. A **soft knee** blends in smoothly around the threshold:

```text
 contribution
      |                                 /
      |                               /    above the knee: brightness - threshold
      |                             /
      |                          _-'
      |                      _--'          inside the knee: smooth quadratic ramp
      |__________________.--'
      |                  :     :           below the knee: nothing
      +------------------+--+--+--------- brightness
                         |  T  |
                     T - knee  T + knee
```

```glsl
uniform float threshold; // e.g. 1.0
uniform float knee;      // e.g. 0.5

vec3 extract_bright(vec3 color) {
    float k = max(knee, 0.0001);
    float brightness = max(color.r, max(color.g, color.b));

    // Quadratic ramp inside [threshold - knee, threshold + knee].
    float soft = clamp(brightness - threshold + k, 0.0, 2.0 * k);
    soft = soft * soft / (4.0 * k);

    float contribution = max(brightness - threshold, soft);

    // Scale the color, keeping its hue.
    return color * contribution / max(brightness, 0.0001);
}
```

### Extract, Then Downsample

Since the output is half resolution, each output pixel covers a 2×2 block of the scene. The order of operations matters (threshold = `1.0`, knee = `0.5`):

```text
 2x2 source block      average first, then extract      extract first, then average
 +-----+-----+
 | 0.2 | 0.2 |         avg = (0.2+0.2+0.2+8.0)/4         (0 + 0 + 0 + 7.0)/4
 +-----+-----+             = 2.15                         = 1.75
 | 0.2 | 8.0 |         extract(2.15) = 1.15              -> the small light keeps
 +-----+-----+                                              most of its energy
```

With a higher threshold the "average first" approach would lose small highlights completely, and they flicker as they move between pixels. So we extract each of the four samples, then average:

```glsl
vec2 texel = 1.0 / vec2(textureSize(source, 0));

vec3 bright = vec3(0.0);
bright += extract_bright(texture(source, uv + texel * vec2(-0.5, -0.5)).rgb);
bright += extract_bright(texture(source, uv + texel * vec2( 0.5, -0.5)).rgb);
bright += extract_bright(texture(source, uv + texel * vec2(-0.5,  0.5)).rgb);
bright += extract_bright(texture(source, uv + texel * vec2( 0.5,  0.5)).rgb);

out_color = vec4(bright * 0.25, 1.0);
```

## Separable Gaussian Blur

A Gaussian blur averages neighbors, giving more weight to closer ones. With a 9-tap kernel the weights look like this:

```text
 weight
 0.227 |                 #
 0.195 |             #   #   #
 0.122 |         #   #   #   #   #
 0.054 |     #   #   #   #   #   #   #
 0.016 | #   #   #   #   #   #   #   #   #
       +-----------------------------------
        -4  -3  -2  -1   0  +1  +2  +3  +4    offset in texels
```

Doing it in 2D directly needs 9 × 9 = **81** samples per pixel. But a Gaussian is **separable**: blurring horizontally and then vertically gives the same result with 9 + 9 = **18** samples.

```text
   2D kernel (81 reads)         horizontal (9)           vertical (9)
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
   . . . . X . . . .     =    . . . . X . . . .    then       X
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
   . . . . . . . . .                                          .
```

The same shader handles both passes. Only the `direction` uniform changes: `(1, 0)` for the first pass, `(0, 1)` for the second, each writing into its own target.

```glsl
uniform sampler2D source;
uniform vec2 direction; // (1,0) horizontal, (0,1) vertical

const float weights[5] = float[](
    0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216
);

void main() {
    vec2 step_uv = direction / vec2(textureSize(source, 0));

    vec3 color = texture(source, uv).rgb * weights[0];

    for (int i = 1; i < 5; ++i) {
        vec2 offset = step_uv * float(i);
        color += texture(source, uv + offset).rgb * weights[i];
        color += texture(source, uv - offset).rgb * weights[i];
    }

    out_color = vec4(color, 1.0);
}
```

Because the blur runs at half resolution, one texel step covers two screen pixels, so the glow is twice as wide for free. For a wider glow, run the H + V pair more than once, or blur at even lower resolutions.

## HDR Composition

The blurred image is **added** to the scene, scaled by a strength value. This happens **before** exposure and tone mapping, so the glow is treated like extra light:

```glsl
color += texture(bloom, uv).rgb * bloom_strength;

// then exposure + tone mapping
```

```text
 scene        bloom           scene + bloom      tone mapped
   .-.         .---.            .---.
   |*|   +   ( ##### )   =    ( #|*|# )   -->   soft glow around the light
   '-'         '---'            '---'
```

In this project, bloom is extracted from the scene **after** fog has been applied, so a lamp inside fog glows less.

## Try It

- In the Lighting panel, toggle bloom and change **Strength**, **Threshold**, and **Knee**.
- Set the knee to almost `0` and move the camera: highlights pop in and out. Increase the knee and the glow fades in smoothly.
- Keep exposure fixed while you compare.

**Watch out:** Lowering the threshold is not the same as raising exposure. A low threshold makes medium-bright surfaces glow too, and the whole scene turns hazy.

## Source Walkthrough

- [bloom-extract.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/bloom-extract.frag): soft-knee bright pass and 2×2 downsample.
- [bloom-blur.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/bloom-blur.frag): one direction of the separable blur.
- [post-process.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/post-process.frag): additive composition.
