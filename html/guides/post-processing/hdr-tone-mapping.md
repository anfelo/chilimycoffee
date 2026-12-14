Every other effect in this guide works on HDR colors, so we start with the color pipeline itself: where the scene's brightness is stored, and how it becomes something a monitor can display.

## Why HDR?

Lighting is additive. A white surface lit by two lights, or a lamp seen directly, easily produces values above `1.0`. A regular 8-bit render target (`RGBA8`) can only store `0.0` to `1.0`, so everything brighter gets **clipped**:

```text
 light value      0.5     1.0     2.0     8.0
                   |       |       |       |
 RGBA8 target     0.5     1.0     1.0     1.0   <- 2.0 and 8.0 look identical
 RGBA16F target   0.5     1.0     2.0     8.0   <- the difference is preserved
```

So we render the scene into a floating-point target (`RGBA16F`) instead. Now a lamp is "8× brighter" than a wall, not "the same white". This extra information is exactly what bloom needs to know what should glow.

Keep all effect math in **linear** space (no gamma applied yet). Blurring, adding light, and mixing fog only behave physically when values are linear.

## Exposure

Exposure is a simple multiplier, like a camera's exposure setting. It decides which part of the HDR range ends up in the visible range.

```glsl
uniform float exposure; // 1.0 = unchanged

vec3 hdr = max(color * exposure, vec3(0.0));
```

```text
 exposure 0.5   dark scene, bright lamps keep their detail
 exposure 1.0   default
 exposure 2.0   shadows lifted, highlights pushed toward white
```

Here exposure is a manual value. Many engines compute it automatically (eye adaptation) from the average scene brightness, but that is not covered in this guide.

## Reinhard Tone Mapping

After exposure we still have values above `1.0`. Tone mapping is a curve that squeezes `[0, ∞)` into `[0, 1)`. The simplest one is Reinhard:

```glsl
vec3 reinhard(vec3 hdr) {
    return hdr / (vec3(1.0) + hdr);
}
```

Small values pass through almost unchanged, while big values get compressed more and more but never reach `1.0`:

```text
 input  (HDR)   0.25   0.5    1.0    2.0    4.0    16.0
 output (LDR)   0.20   0.33   0.50   0.67   0.80   0.94
```

Compare it with simply clamping (not to scale):

```text
 output
  1.0 |         +---------------------------  clamp: 1.0, 2.0, 4.0 all become 1.0
      |        /
  0.8 |       /                     ....'''''  Reinhard: 4.0 -> 0.8
      |      /             ....'''''
  0.6 |     /       ...''''
      |    /    ..''
  0.4 |   /  .''
      |  / .'
  0.2 | /.'
      |/'
  0.0 +---------+---------+---------+---------  input (HDR)
      0        1.0       2.0       3.0      4.0
```

With clamping, all highlights flatten into the same white. With Reinhard, a bright lamp is still visibly brighter than a lit wall.

**Note:** Reinhard is applied per channel here. Very saturated bright colors drift toward white, which usually looks natural for light sources. Curves like ACES or AgX give a more filmic look, but the idea is the same.

## Display Output

Tone mapping gives us linear values in `[0, 1)`. Monitors expect **sRGB-encoded** values, so one last conversion is needed. There are two ways to do it, pick **one**:

```text
 Option A: sRGB render target       Option B: manual encoding
 ---------------------------        ------------------------------
 shader writes linear color         shader writes pow(color, 1/2.2)
 hardware encodes on write          target is plain UNORM
```

```glsl
// Only when the output target is NOT an sRGB format.
color = pow(color, vec3(1.0 / 2.2));
```

In this project the swapchain uses an sRGB format, so the shader writes linear values and the hardware does the encoding.

## Where It Sits in the Pipeline

Tone mapping is the last scene operation. Everything before it (SSAO, fog, depth of field, bloom) works in HDR:

```text
 HDR scene --> SSAO --> fog --> DoF --> + bloom --> exposure --> Reinhard --> sRGB --> screen
 '----------------------- linear HDR (RGBA16F) -----------'                  '-- LDR --'
```

The final step of the shader:

```glsl
vec3 color = sample_dof(uv);                     // HDR
color += texture(bloom, uv).rgb * bloom_strength; // still HDR

vec3 hdr = max(color * exposure, vec3(0.0));
color = hdr / (vec3(1.0) + hdr);                 // now [0, 1)

out_color = vec4(color, 1.0);                    // sRGB target encodes it
```

## Try It

- Change **Exposure** in the Lighting panel and look at a bright highlight: at low exposure it keeps its shape, at high exposure it washes out.
- Keep exposure fixed while comparing the other effects, otherwise you are comparing two changes at once.

**Watch out:** Do not apply gamma twice. If the target is already sRGB and the shader also does `pow(color, 1/2.2)`, the image looks pale and washed out.

## Source Walkthrough

- [post-process.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/post-process.frag): exposure and Reinhard mapping in `main`.
- [Vulkan backend](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/renderer/backend/vulkan): HDR image and swapchain formats.
