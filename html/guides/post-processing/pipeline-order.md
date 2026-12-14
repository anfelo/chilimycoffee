> Section outline — connect the individual techniques in the repository's rendering order.

## The Complete Pipeline

The reading order introduces concepts incrementally; the execution order follows the image dependencies below.

```text
Shadow maps -> HDR scene + depth
                    |
                    v
          SSAO evaluation + composition
                    |
                    v
           Fog evaluation + composition
                    |
                    +----> Bright extraction -> Gaussian blur ----+
                    |                                             |
                    v                                             |
              Depth of field                                      |
                    |                                             |
                    v                                             |
              Bloom composition <---------------------------------+
                    |
                    v
          Exposure -> Reinhard tone mapping
                    |
                    v
             Transition mask -> UI overlay -> Present
```

## Trace the Inputs and Outputs

- Identify the color image consumed and produced at each stage.
- Show which effects reuse the original scene depth.
- Mark half-resolution evaluation targets for SSAO, fog, and bloom.
- Distinguish logical operations from render passes: depth of field, bloom composition, tone mapping, and transitions share the final shader.

## Why This Order?

- Explain the repository's choice to compose SSAO before fog.
- Show that bloom is extracted from the fogged HDR scene, before depth-of-field sampling.
- Explain adding bloom before exposure and tone mapping.
- Keep the UI outside the scene's post-processing and transition mask.

## Effect Interactions

- Plan comparisons of bloom with changing exposure and fog density.
- Compare SSAO on its own with SSAO under fog.
- Show depth of field with bloom enabled and disabled.
- Discuss alternative orderings as experiments, not additional implemented pipelines.

**Watch out:** Post-processing operations generally cannot be reordered without changing the image.

## Source Walkthrough

- [vulkan.odin](https://codeberg.org/anfelo/postprocessing/src/branch/main/src/renderer/backend/vulkan/vulkan.odin): pass recording and resource connections.
- [post-process.frag](https://codeberg.org/anfelo/postprocessing/src/branch/main/resources/shaders/post-process.frag): final composition order.
