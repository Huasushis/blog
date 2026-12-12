#import "@preview/cetz:0.4.2"

#html.frame(cetz.canvas({
  import cetz.draw: *
  line((0, 0), (2, 0), (1, 1), close: true)
}))
