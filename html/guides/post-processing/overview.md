Post-processing is used in graphics programming to change the looks of a scene. This is accomplished with intermediate
scene render passes. The idea is to draw the scene to an off-screen buffer (framebuffer) and then use this as an image
input for the next pass. We can then sample that scene image to modify each of the fragments of the final screen buffer
based on some parameters.

## From Scene to Final Image

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/postprocessing.png" alt="Graphics Post-processing Diagram" width="600" />

1. Render the scene into off-screen color and depth attachments instead of presenting it immediately.
2. Sample those textures in a fullscreen shader. An effect may use one pixel, a neighborhood of pixels, or reconstructed positions from depth.
3. Write the result into another render target, or into the presentation image when no more scene effects are needed.

## Simple Examples

These images illustrate general post-processing operations. They are not a list of the effects implemented in this repository.

#### Blur effect

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/blur.png" alt="Scene with blur effect" width="600" />

#### Grayscale

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/grayscale.png" alt="Scene with grayscale effect" width="600" />

#### Edges

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/edges.png" alt="Scene with edges effect" width="600" />

#### Kernels

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/kernels.png" alt="Scene with kernels effect" width="600" />

These effects are just a taste of what can be accomplished with a post-processing pipeline.

## Techniques in This Project

- **HDR and tone mapping:** Keep bright-light information, then map it into a displayable range.
- **Bloom:** Spread bright highlights into a soft glow.
- **SSAO:** Approximate contact shading from nearby surfaces visible in the depth buffer.
- **Depth of field:** Blur surfaces away from a chosen focus distance.
- **Atmospheric fog:** Add distance haze and height-dependent ground fog.
- **Screen transitions:** Hide the scene using animated visibility masks.
