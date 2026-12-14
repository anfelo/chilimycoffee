## Prerequisites

- Odin with its core and vendor packages.
- `make` and `glslc` on the `PATH`.
- A Vulkan SDK/runtime and compatible GPU/driver. The renderer currently requests Vulkan 1.4 and `VK_KHR_swapchain_maintenance1`.
- On macOS, MoltenVK and a Vulkan loader. Check the linker paths in `src/main.odin`; the repository currently searches `/usr/local/lib`.
- Validation layers when enabled. Linux and Windows support are not verified by the repository.

Use the [repository README](https://codeberg.org/anfelo/postprocessing) as the source for current requirements.

## Build and Run

```sh
git clone https://codeberg.org/anfelo/postprocessing.git
cd postprocessing
make
```

Explain how `make` compiles GLSL to SPIR-V and runs `odin run src`. Run from the project root so asset paths resolve. Shader binaries are embedded at compile time, so shader changes require rebuilding the application.

## Explore the Demo

- Move with `W` / `A` / `S` / `D` or the arrow keys; use `Space` / `Left Ctrl` to move vertically.
- Hold the right mouse button to look around; use the wheel to change field of view.
- Press `T` to toggle the runtime UI and `Esc` to quit.
- Find bloom, SSAO, and exposure under **Lighting**, depth of field under **Camera**, and atmospheric effects under **Fog**.
- Note that transitions are implemented but are not exposed in the demo UI.

## Establish a Baseline

- Pick a fixed camera view and disable optional effects for comparison.
- Keep exposure fixed when comparing bloom, SSAO, fog, and depth of field.
- Capture the baseline and record the settings used for later examples.

## Find the Code

Follow the [implementation map](/guides/post-processing/resources) from the application settings to the Vulkan backend and GLSL shaders.
