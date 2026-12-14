Up until now we have been using one lighting model for the entire scene. The [Phong lighting model](/guides/3d-engine/lights-on), as discussed before, is a very simple approximation to realistic lighting and also very efficient.

But there are other models out there that try to overcome the limitations or defects of the Phong lighting model, or simply add a different feel to the scene. We will explore some of those here.

### Blinn-Phong

The [Blinn-Phong](https://en.wikipedia.org/wiki/Blinn%E2%80%93Phong_reflection_model) model is a modification to the Phong model. It fixes the reflection issues from the traditional Phong model by using a halfway vector between the view vector and the light direction. This halfway vector is the compared to the normal vector of the surface to calculate the amount of reflection.

This is a code snippet of the calculation in the fragment shader:

```glsl
vec3 lightDir   = normalize(lightPos - FragPos);
vec3 viewDir    = normalize(viewPos - FragPos);
vec3 halfwayDir = normalize(lightDir + viewDir);

float spec = 0.0;
if(withBlinn) {
    vec3 halfwayDir = normalize(lightDir + viewDir);
    spec = pow(max(dot(normal, halfwayDir), 0.0), 16.0);
} else {
    vec3 reflectDir = reflect(-lightDir, normal);
    spec = pow(max(dot(viewDir, reflectDir), 0.0), 8.0);
}
```

### Gooch Shading Model
[TODO](https://en.wikipedia.org/wiki/Gooch_shading)

### Toon or Cel Shading Model
[TODO](https://en.wikipedia.org/wiki/Cel_shading)
