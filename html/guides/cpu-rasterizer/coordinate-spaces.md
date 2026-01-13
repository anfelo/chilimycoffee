Before I can draw a 3D object I need to convert the 3D coordinates to the screen space which is in 2D coordinates. This is done by converting the object's coordinates with a series of transformations.

<img src="https://fly.storage.tigris.dev/cmc-bucket/images/coordinate_spaces.png" alt="Coordinate spaces transformations" width="600" />

Initially, I have my object in local coordinates, this is usually values between `-0.5` and `0.5`, but it depends
