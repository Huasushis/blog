// Text is passed as data. Keep the right half free for the hill and the reader.
#let headline = sys.inputs.at("headline")
#let domain = sys.inputs.at("domain")
#let h = int(sys.inputs.at("height")) * 1pt
#set page(width: 1200pt, height: h, margin: 0pt)
#set text(lang: "zh", font: ("Noto Serif CJK SC", "Noto Serif SC", "SimSun"))
#place(top + left, dx: 600pt - h, image("observatory.png", width: h * 2, height: h))

#context {
  let lines = headline.split("\n")
  let weight = 500
  let width = calc.max(..lines.map(s =>
    measure(text(size: 1pt, weight: weight, tracking: .025em, s)).width))
  let size = calc.min(if lines.len() > 2 { 64pt } else { 96pt }, 475pt / calc.max(width / 1pt, 1))
  let hd = block(width: 500pt, inset: 0pt)[
    #set text(size: size, weight: weight, fill: rgb("#192a44"), tracking: 0.025em)
    #set par(leading: .36em)
    #lines.join(linebreak())
  ]
  let top-y = h * .5 - (measure(hd).height + 86pt) / 2
  place(top + left, dx: 72pt, dy: top-y, hd)
  place(top + left, dx: 75pt, dy: top-y + measure(hd).height + 57pt,
    text(font: "DejaVu Sans Mono", weight: "bold", size: calc.min(32pt, 680pt / domain.len()),
         tracking: 1.4pt, fill: rgb("#125362"), domain))
}