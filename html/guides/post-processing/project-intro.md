In this project we explore what happens after a 3D scene has been rendered: how we turn its color and depth buffers into the final image on screen.

We will use the [Post-Processing Engine](https://codeberg.org/anfelo/postprocessing), written in **Odin and Vulkan**, with effects implemented in **GLSL**. The focus is on understanding the techniques and following their implementation, rather than building a Vulkan renderer from scratch.

This guide is being structured first. The technique pages contain outlines for the explanations, code walkthroughs, and visual comparisons to come.

## Objective

Build a post-processing pipeline using framebuffers and implementation of the following concepts:

- Off-screen render targets and fullscreen passes
- HDR, exposure, and Reinhard tone mapping
- Bloom with bright-pass extraction and separable Gaussian blur
- Screen-space ambient occlusion (SSAO) with depth-aware filtering
- Depth of field with a signed circle of confusion
- Distance fog and ray-marched ground fog
- Fade, wipe, iris, and dissolve transitions

**Deliverable:** A 3D scene with multiple postprocessing techniques and tweak controls.

## Before We Start

Familiarity with basic 3D rendering, textures, fragment shaders, and coordinate spaces will help. The [3D Renderer guide](/guides/3d-engine) provides background, although that project uses OpenGL rather than Vulkan.

## Guide Roadmap

1. **Foundations:** Define post-processing, render into textures, and recover positions from depth.
2. **Techniques:** For each effect, explain the visual goal, inputs, algorithm, shader implementation, controls, and limitations.
3. **Putting It Together:** Trace the actual pass order, compare results, and discuss debugging and performance.

Lighting, model loading, shadow maps, and the skybox support the demo scene but are not the post-processing techniques covered here.
