A real camera lens can only focus at one distance. Objects at that distance are sharp, everything in front or behind gets blurry. Depth of field (DoF) recreates this in screen space: we use the depth buffer to decide how much each pixel should be blurred.

```text
   camera
    [ ]  ---->   foreground        focus distance        background
                  (blurry)            (sharp)             (blurry)
                    ~~~                 |||                 ~~~
```

It is an approximation. A real lens gathers light from different angles, while we only have one flat image to blur.

## Inputs and Algorithm

```text
 depth --> linear depth --> circle of confusion --> blur radius (pixels)
                                                          |
 HDR scene ---------------------------------------> disk blur --> mix(sharp, blurred)
```

DoF only needs the HDR scene and the depth buffer. In this project it runs inside the final shader, before bloom is added.

## Circle of Confusion

When a point is out of focus, it doesn't show up as a point but as a small disk. That disk is called the **circle of confusion** (CoC). Its size is our blur radius.

```text
 point AT the focus distance:      lens rays meet on the sensor    ->  sharp dot     .

                                      \
                                   ====>  .
                                      /

 point OUT of focus:               lens rays meet before/after it  ->  blurry disk  ( O )

                                      \     |
                                   ====> X  |  <- sensor sees a disk, not a dot
                                      /     |
```

We use a **signed** CoC: negative in front of the focus distance, positive behind it.

```glsl
uniform float focus_distance; // scene units
uniform float blur_scale;     // how quickly things blur
uniform float max_radius;     // in pixels

float signed_coc(float z) {
    float coc = blur_scale * (z - focus_distance) / max(z, 0.001);
    return clamp(coc, -max_radius, max_radius);
}
```

`z` is the linear depth (see [SSAO](/guides/post-processing/ssao#reconstructing-the-surface) for `linear_depth`). Plotting the CoC against distance:

```text
 CoC (pixels)
  +max |                                     ____________________
       |                            ___.---''
       |                     __.--''
     0 |-------------------*-------------------------------------- distance z
       |               _.-'|
       |            .-'    focus distance
       |          /
  -max |_________/
       |
        foreground: blurs fast        background: blurs slowly, levels off
```

Like a real lens, the blur grows very fast for objects close to the camera and levels off for far ones.

## Golden-Angle Disk Sampling

To blur a pixel, we average samples inside a disk with the CoC radius. The samples are placed in a **golden-angle spiral**: each sample rotates by about 137.5° and moves a little further out. This covers the disk evenly without visible rings or grid patterns.

```text
              .       .
          .       .       .
       .      .   .   .      .
         .     .  *  .     .        * = center pixel
       .      .   .   .      .      . = 32 samples
          .       .       .
              .       .
```

Using `sqrt(fraction)` for the radius keeps the density even: without it, samples would pile up in the center.

```glsl
const int   SAMPLE_COUNT = 32;
const float GOLDEN_ANGLE = 2.39996323; // radians

vec3 sample_dof(vec2 uv) {
    vec3 sharp = texture(scene, uv).rgb;

    float z = linear_depth(texture(depth_tex, uv).r);
    float coc = signed_coc(z);
    float radius = abs(coc);

    if (radius <= 0.5) {
        return sharp; // less than half a pixel: already sharp
    }

    vec2 texel = 1.0 / vec2(textureSize(scene, 0));

    vec3 sum = sharp;
    float weight = 1.0;

    for (int i = 0; i < SAMPLE_COUNT; ++i) {
        float fraction = (float(i) + 0.5) / float(SAMPLE_COUNT);
        float r = sqrt(fraction) * radius;
        float angle = float(i) * GOLDEN_ANGLE;

        vec2 offset = vec2(cos(angle), sin(angle)) * r * texel;

        // Stay inside the image to avoid sampling garbage at the borders.
        vec2 s_uv = clamp(uv + offset, texel * 0.5, 1.0 - texel * 0.5);

        float w = sample_weight(coc, z, s_uv); // see "Depth Rejection"
        sum += texture(scene, s_uv).rgb * w;
        weight += w;
    }

    vec3 blurred = sum / weight;

    // Fade the blur in, instead of switching on at 0.5 pixels.
    return mix(sharp, blurred, smoothstep(0.5, 1.5, radius));
}
```

The early exit is also a performance win: pixels in focus skip all 32 samples.

## Depth Rejection

A naive disk blur has a problem. A blurry background pixel right next to a sharp foreground object will pull in the foreground's color, so a "halo" of the object bleeds into the background:

```text
 without rejection                       with rejection

  background | sharp                     background | sharp
  (blurry)   | foreground                (blurry)   | foreground
             |                                      |
  . . . . # #|####                       . . . . . .|####
         ^^^                                        ^
   foreground color smeared              background samples that land on the
   into the background                   closer object are ignored
```

When blurring a background pixel (positive CoC), we ignore samples that are clearly **closer** to the camera:

```glsl
float sample_weight(float center_coc, float z, vec2 s_uv) {
    if (center_coc <= 0.0) {
        return 1.0; // foreground pixels: no rejection
    }

    float sample_z = linear_depth(texture(depth_tex, s_uv).r);
    float closer_by = z - sample_z; // > 0 when the sample is in front

    // Small tolerance so continuous surfaces still blur normally.
    float tolerance = max(0.05, z * 0.02);

    return 1.0 - smoothstep(tolerance, tolerance * 2.0, closer_by);
}
```

This fixes background bleeding, but the foreground has the opposite problem: a blurry foreground object should spread **over** the sharp background behind it. With a single image we can't do that properly, because we don't know what is behind the object. Production engines solve this by splitting the image into near and far layers.

## Try It

- In the Camera panel, enable DoF and change **Focus distance**, **Blur strength**, and **Max radius**.
- Focus on a near object, then a middle one, then the background.
- Look at the silhouette of a foreground object against a sharp background to see the limitation above.

**Watch out:** Blurring cannot reveal what is hidden behind a foreground object. The edges of a blurred foreground object will always look harder than in a real photo.

## Source Walkthrough

- [post-process.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/post-process.frag): `linear_depth`, `signed_coc_pixels`, and `sample_dof`.
