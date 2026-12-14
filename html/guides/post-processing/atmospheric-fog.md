In the real world, air isn't perfectly clear. The farther away something is, the more it fades into the color of the sky. This is one of the strongest depth cues we have: without it, distant mountains look like they are painted right behind the closest tree.

We implement two kinds of fog, both driven by the depth buffer:

- **Distance fog:** depends only on how far a pixel is from the camera.
- **Ground fog:** a layer that is dense near the ground and thins out with height.

This is not volumetric lighting: the fog doesn't cast shadows or show light shafts. It only blends the scene toward a fog color.

## Inputs and Passes

```text
                                         half resolution
 depth --> world position --> [ fog amount: 0 = clear, 1 = full fog ]
                                                 |
                                                 v
 HDR scene ------------------------------> [ composite ] --> fogged HDR scene
                                            full resolution
```

The expensive part, computing the fog amount, runs at half resolution. Fog changes slowly across the screen, so this is hard to notice. Composition then runs at full resolution and blends the scene with the fog color.

## Reconstructing World Position

Both kinds of fog need the 3D position of each pixel. We use the same idea as in [SSAO](/guides/post-processing/ssao#reconstructing-the-surface) and go one step further, from view space to world space:

```glsl
uniform mat4 inverse_projection;
uniform mat4 inverse_view;

vec3 world_position(vec2 uv, float depth) {
    // [0, 1] depth range. For OpenGL use depth * 2.0 - 1.0.
    vec4 ndc  = vec4(uv * 2.0 - 1.0, depth, 1.0);
    vec4 view = inverse_projection * ndc;
    view /= view.w;
    return (inverse_view * view).xyz;
}

// The camera position is the translation column of the inverse view matrix.
vec3 camera_position = inverse_view[3].xyz;
```

Pixels that hit the sky (`depth == 1.0`) are skipped. The sky already has the fog color.

## Distance Fog

Measure the distance from the camera to the pixel, then turn it into an amount between `0` and `1`:

```glsl
float d = length(world_pos - camera_position);
float distance_in_fog = max(d - start_distance, 0.0);
```

There are two families of curves:

**Range based**, controlled by start and end distances:

```glsl
float t = clamp(distance_in_fog / (end_distance - start_distance), 0.0, 1.0);

float linear = t;
float smooth = smoothstep(0.0, 1.0, t);
```

**Density based**, more physical. Light gets absorbed a little bit at every step, which leads to an exponential falloff:

```glsl
float optical_depth = density * distance_in_fog;

float exponential         = 1.0 - exp(-optical_depth);
float exponential_squared = 1.0 - exp(-optical_depth * optical_depth);
```

```text
 linear                    exponential               exponential squared
 1.0 |         +------     1.0 |          ______     1.0 |          ______
     |        /                |     _.--'               |        .'
     |       /                 |   .'                    |       /
     |      /                  |  /                      |      /
     |     /                   | /                       |   _.'
 0.0 +----+----+------     0.0 +/----------------    0.0 +--'-------------
        start end                start                    start
```

- **Linear / smooth** reach full fog exactly at the end distance. Easy to control.
- **Exponential** starts strong and never fully reaches `1.0`. Looks natural.
- **Exponential squared** keeps the near area clear, then closes in quickly.

## Ground Fog

Ground fog is thick near the ground and fades with height:

```glsl
float density(float height) {
    float h = max(height - ground_height, 0.0);
    return base_density * exp(-h * height_falloff);
}
```

Because the density changes along the view ray, we can't use a simple formula. Instead we **ray march**: walk from the camera to the surface in small steps and add up the density we pass through.

```text
 height
   ^
   |  camera
   |    *
   |     \
   |      o                                       thin
   |  . . .o. . . . . . . . . . . . . . . . . .
   |  : : : o : : : : : : : : : : : : : : : : :
   |  ::::::::o::::::::::::::::::::::::::::::::   thick
   +===========X===================================> ground
               ^ surface from the depth buffer

   o = sample along the ray: optical_depth += density(height) * step_length
```

```glsl
vec3 ray = world_pos - camera_position;
float ray_length = length(ray);
vec3 dir = ray / ray_length;

// Number of steps from a target step length, limited by max_samples.
int steps = int(clamp(ceil(ray_length / target_step_length), 1.0, float(max_samples)));
float step_length = ray_length / float(steps);

float optical_depth = 0.0;

for (int i = 0; i < steps; ++i) {
    vec3 p = camera_position + dir * (float(i) + 0.5) * step_length;

    optical_depth += density(p.y) * step_length;

    // Already opaque: more steps won't change anything.
    if (optical_depth >= stop_optical_depth) break;
}

float fog_amount = 1.0 - exp(-optical_depth);
```

**Optical depth** is "how much fog is between the camera and the surface". Converting it with `1.0 - exp(-x)` is the same idea as exponential distance fog.

The step count adapts to the distance: close pixels need few steps, far pixels need more, up to `max_samples`. Stopping early once the fog is opaque saves a lot of work when looking across a thick layer.

## Animated Patches

A uniform fog layer looks flat. To break it up, we multiply the density by a noise value, sampled in **world space** using the position's `xz`:

```text
 top view of the fog density

   ..::==::..    ..::..        ::===::
   .:=##=:.    .:===:.     .::=###=:.     ---> wind moves the pattern
    .:==:.      .::..       .:===:.

   . = thin fog    # = thick fog
```

```glsl
float patch_multiplier(vec3 p, float time) {
    vec2 pos = p.xz - wind_velocity * time;    // move with the wind

    // Domain warping: offset the lookup with another noise,
    // so the patches swirl instead of sliding like a texture.
    vec2 warp = vec2(noise(pos * warp_scale + vec2(31.8, 12.4)),
                     noise(pos * warp_scale + vec2(8.3, 47.1))) * 2.0 - 1.0;
    pos += warp * warp_strength;

    float broad  = noise(pos * noise_scale);
    float detail = noise(pos * noise_scale * 2.0 + vec2(17.3, 9.2));
    float n = mix(broad, detail, detail_weight);

    // contrast 0 = uniform fog, 1 = from no fog to double density
    return 1.0 + (n * 2.0 - 1.0) * patch_contrast;
}

// inside the ray march loop:
optical_depth += density(p.y) * patch_multiplier(p, time) * step_length;
```

Sampling in world space is important: the patches stay in place in the world when the camera moves. Sampling in screen space would make the fog "stick" to the camera.

## Composition and Banding

The composite pass blends the scene with the fog color:

```glsl
vec3 color = texture(scene, uv).rgb;
float amount = texture(fog_amount_tex, uv).r;

// Thin fog is slightly tinted, thick fog becomes the sky color.
vec3 fog_color = mix(sky_color * thin_tint, sky_color, smoothstep(0.0, 1.0, amount));

color = mix(color, fog_color, amount);
```

Fog creates long, smooth gradients. On 8-bit output, smooth gradients show visible steps called **banding**:

```text
 smooth gradient:   ......::::::======######     <- visible steps
 with dither:       ...:..::.:=:==:==#=###     <- steps break into fine noise
```

Adding a tiny bit of per-pixel noise hides the steps:

```glsl
float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise = hash21(floor(gl_FragCoord.xy)) - 0.5;
color += noise * dither_strength * amount;
```

## Try It

- In the Fog panel, switch between the distance modes and compare them from the same camera position.
- Switch to ground fog and change **Ground height** and **Falloff**. Lower the camera into the fog and look across it.
- Enable patches and change the wind and warp settings.
- Lower the target step length or raise the max samples to see the cost of better quality.

**Watch out:** Forward depth and camera-to-surface distance are different. Using the depth value directly makes the fog thinner at the screen edges and changes as the camera rotates:

```text
              screen edge
 camera *-------- z ---------> |   same forward depth z
         \                     |
          \------- distance ---|   but the edge pixel is farther away
```

Always use `length(world_pos - camera_position)`.

## Source Walkthrough

- [fog-amount.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/fog-amount.frag): world reconstruction, distance fog, ray-marched ground fog, and patches.
- [fog-composite.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/fog-composite.frag): fog color, blending, and dithering.
