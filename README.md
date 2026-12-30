# js-jigsaw-puzzle

[Demo URL](https://dmitry-kucher.github.io/js-jigsaw-puzzle/)


Choose a local image in the demo to make a new puzzle. The picture stays in the browser. Shuffle pieces keeps the current picture.

To launch the puzzle with a picture already on the host site, pass its URL path in the `image` query parameter. For example, `/puzzle/?image=%2Fimages%2Fpainting.jpg`. The picture must be served from the same origin as the puzzle.

Choose one of three piece counts before or during a game. The counts depend on the picture’s proportions so that the pieces are closer to square. Changing the count starts a fresh layout of the current picture.

A catalogue can provide a same-origin `paintings.json` keyed by slug with `title`, `author`, `image` and `page`. Launch with `?painting=slug` to show the artwork credit and return link after completion.
