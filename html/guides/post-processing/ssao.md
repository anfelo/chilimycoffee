Look at the corner of a room: it is darker than the middle of the wall, even without a direct shadow. Less of the surrounding light can reach into creases, corners, and spots where two objects touch. This is **ambient occlusion**.

Screen-Space Ambient Occlusion (SSAO) approximates it using only the depth buffer of the current frame.

```text
 shadow maps:  "is this point hidden from THE LIGHT?"         -> sharp, directional
 SSAO:         "how much nearby geometry surrounds this point?" -> soft contact shading
```

## Inputs and Passes

```text
                      half resolution
 depth buffer --> [ SSAO evaluation ] --> AO amount (1 = open, 0 = fully occluded)
      |                                         |
      v                                         v
 HDR scene -----------------------------> [ blur + composite ] --> scene * AO
                                            full resolution
```

1. **Evaluation** (half resolution): for each pixel, estimate how occluded it is. The result is noisy.
2. **Composition** (full resolution): smooth the noise with a depth-aware blur and darken the scene.

## Reconstructing the Surface

The depth buffer only stores one number per pixel, but we need a 3D position. To get it, we undo the projection.

First, convert the stored depth to a linear distance from the camera. This version assumes a `[0, 1]` depth range (Vulkan, D3D):

```glsl
float linear_depth(float depth) {
    return (near * far) / (far - depth * (far - near));
}
```

**Note:** In OpenGL the default depth range is `[-1, 1]`, so the formula is different. If you are unsure, use the inverse projection matrix as shown below. It works with any convention.

```glsl
uniform mat4 inverse_projection;

vec3 view_position(vec2 uv, float depth) {
    // For OpenGL, use: vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0)
    vec4 ndc  = vec4(uv * 2.0 - 1.0, depth, 1.0);
    vec4 view = inverse_projection * ndc;
    return view.xyz / view.w;
}
```

Depending on the API, you may need to flip `uv.y`. The result is a view-space position, with the camera looking along `-Z`.

### Normals Without a Normal Buffer

We also need the surface normal. This project has no normal buffer, so it derives the normal from neighboring positions. `dFdx` and `dFdy` give the difference between this pixel's position and its right and lower neighbor:

```text
       P ------ dFdx(P) ----->  P right
       |
    dFdy(P)            normal = cross(dFdx(P), dFdy(P))
       |
       v
    P below
```

```glsl
vec3 p = view_position(uv, depth);
vec3 normal = normalize(cross(dFdx(p), dFdy(p)));

// Make sure the normal faces the camera.
if (dot(normal, -p) < 0.0) normal = -normal;
```

## Sampling the Hemisphere

Now the main idea: scatter points in a **hemisphere** above the surface and check how many of them are buried inside geometry.

```text
 side view of a corner

                          |
       o         o        |
                       x  |  <- wall
     o       ^ N    x     |
             |  x         |
   o         |            |      o = sample in open air
 ============P============+      x = sample inside geometry (occluded)
            floor

 AO = 1 - (occluded samples / total samples)
```

A point in the middle of the floor has all samples in open air (AO ≈ 1). A point in the corner has many samples inside the wall (AO < 1), so it gets darker.

### Is a Sample Occluded?

We can't ask the depth buffer "is this point inside geometry?". But we can project the sample to the screen and compare it with what the camera sees at that pixel:

```text
 camera                     the depth buffer surface at the sample's pixel
   *--------------------------------|
                                    |   * sample
                                    |
 visible surface is CLOSER than the sample  ->  sample is hidden  ->  occluded
```

```glsl
uniform float radius; // in scene units
uniform float bias;   // avoids self-occlusion on flat surfaces

float occlusion = 0.0;

for (int i = 0; i < SAMPLE_COUNT; ++i) {
    // Hemisphere direction around the normal (see below).
    vec3 s = p + sample_direction(i) * radius * sample_scale(i);

    vec2 s_uv = project_to_uv(s);          // view space -> screen UV
    if (any(lessThan(s_uv, vec2(0.0))) || any(greaterThan(s_uv, vec2(1.0)))) {
        continue;                          // off-screen: no information
    }

    vec3 surface = view_position(s_uv, texture(depth_tex, s_uv).r);

    // Ignore surfaces much farther away in depth (e.g. a distant background).
    float range = 1.0 - smoothstep(radius * 0.5, radius, abs(p.z - surface.z));

    // View Z is negative: a larger Z is closer to the camera.
    float blocked = surface.z >= s.z + bias ? 1.0 : 0.0;

    occlusion += blocked * range;
}

float ao = 1.0 - occlusion / float(SAMPLE_COUNT);
```

The **range check** matters. Without it, a character standing in front of a far mountain would get a dark outline, because the mountain pixels behind it "occlude" samples even though they are kilometers away:

```text
   character edge     far background
        |                  :
        P   o  o  ->  sample lands on background pixel
        |                  :    big depth difference -> weight ~ 0
```

### Sample Directions

The project uses 32 samples spread over the hemisphere with the **golden angle** (≈ 137.5°), which spreads points evenly without visible rings. The samples are built in a local space where `z` is the normal, then rotated into view space with a tangent basis:

```glsl
// Two directions perpendicular to the normal.
vec3 helper    = abs(normal.z) < 0.999 ? vec3(0, 0, 1) : vec3(0, 1, 0);
vec3 tangent   = normalize(cross(helper, normal));
vec3 bitangent = cross(normal, tangent);

float f      = (float(i) + 0.5) / float(SAMPLE_COUNT);
float angle  = float(i) * 2.39996323 + rotation; // golden angle + per-pixel rotation
float ring   = sqrt(1.0 - f * f);

vec3 local = vec3(cos(angle) * ring, sin(angle) * ring, f);
vec3 dir   = tangent * local.x + bitangent * local.y + normal * local.z;
```

Two tricks reduce artifacts:

- **Per-pixel rotation:** each pixel rotates the pattern by a different (but stable) amount. Neighboring pixels then test different directions, which turns banding into fine noise that is easy to blur.
- **Varying distance:** samples are placed at different distances from `P` (`sample_scale`), more of them close to the surface. Close samples catch small contact details.

## Filtering and Composition

The raw AO is noisy. A normal blur would remove the noise, but also smear dark AO across object edges. Instead we use a **bilateral filter**: a 5×5 blur where each neighbor's weight also depends on how similar its depth is.

```text
 5x5 neighborhood around C          weight = spatial weight x depth weight

  near near near | far  far
  near near near | far  far         neighbors on the same surface: weight ~ 1
  near near  C   | far  far         neighbors across the depth edge: weight ~ 0
  near near near | far  far
  near near near | far  far         -> noise is smoothed, edges stay sharp
```

```glsl
uniform float depth_sigma; // scene units, how strict the depth test is

float sum = 0.0, weight_sum = 0.0;

for (int y = -2; y <= 2; ++y)
for (int x = -2; x <= 2; ++x) {
    vec2 n_uv = uv + vec2(x, y) * ao_texel;

    float spatial = exp(-float(x * x + y * y) / (2.0 * 1.5 * 1.5));

    float diff  = (linear_depth(texture(depth_tex, n_uv).r) - center_z) / depth_sigma;
    float depth = exp(-0.5 * diff * diff);

    float w = spatial * depth;
    sum        += texture(ao_tex, n_uv).r * w;
    weight_sum += w;
}

float ao = weight_sum > 0.0 ? sum / weight_sum : 1.0;

// strength 0 = no AO, 1 = full AO
float visibility = mix(1.0, ao, strength);
out_color = vec4(scene_color * visibility, 1.0);
```

## Try It

- In the Lighting panel, change **Radius**, **Bias**, **Strength**, and **Depth rejection**.
- Look at where objects touch the ground: that is where SSAO should be most visible.
- A big radius gives wide dark halos; a tiny radius only darkens the tightest creases.

## Limitations

- **Screen-space only:** geometry that is hidden or off-screen doesn't occlude anything. AO changes as objects enter and leave the view.
- **Reconstructed normals** are unreliable at depth edges, where neighboring pixels belong to different objects.
- **Darkens everything:** this project multiplies the final scene color, so even directly lit areas get darker. A more correct approach applies AO only to the ambient light term, which requires doing it during lighting.

**Watch out:** A too large radius or too small bias turns contact shading into broad halos or a dirty, self-shadowed look on flat surfaces.

## Source Walkthrough

- [ssao.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/ssao.frag): reconstruction, hemisphere sampling, and occlusion test.
- [ssao-composite.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/ssao-composite.frag): bilateral filter and composition.
