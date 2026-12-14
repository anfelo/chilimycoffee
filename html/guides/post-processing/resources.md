This is a list of links of all the resources we used during this project.

### Project Source Code

[Post-Processing Engine](https://codeberg.org/anfelo/postprocessing) — source code, prerequisites, build instructions, controls, and known limitations.

### Implementation Map

- [GLSL shaders](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders): effect algorithms and fullscreen rendering.
- [Vulkan backend](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/renderer/backend/vulkan): render targets, pipelines, descriptors, synchronization, and GPU timing.
- [Renderer interface](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/renderer): effect settings and rendering entry points.
- [Demo application](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/app): scene setup, defaults, and runtime controls.
- [Makefile](https://codeberg.org/anfelo/postprocessing/src/branch/main/Makefile): GLSL compilation and application launch.

Each technique page links to its relevant shaders. These links follow the repository's `main` branch, so the implementation may evolve.

### Background

- [3D Renderer](/guides/3d-engine): rendering fundamentals from our OpenGL project.
- [Framebuffer & Postprocessing](/guides/3d-engine/framebuffer-postprocessing): an introduction to processing a rendered image.
