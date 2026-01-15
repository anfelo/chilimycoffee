Previously, I described a simple view matrix that is fixed in one position. But I would like to make this a bit more interesting by introducing the `Camera` struct.

The `Camera` is an entity that moves around the screen and it allows me to modify how the view looks. For example, how far objects look like. I have taken this camera out of [LearnOpenGL]

```cpp
struct Camera {
    // camera Attributes
    Vec3 position;
    Vec3 front;
    Vec3 up;
    Vec3 right;
    Vec3 worldUp;
    // euler Angles
    float yaw;
    float pitch;
    // camera options
    float movementSpeed;
    float mouseSensitivity;
    float zoom;
};
```
