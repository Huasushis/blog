// Keep definitions and references separate. Python assigns stable, unique
// HTML anchors in reading order for both Markdown and Typst.
#let template-notes(content) = {
  show footnote: it => context {
    if target() == "html" {
      let repeated = type(it.body) == label
      let original = if repeated { query(it.body).first() } else { it }
      let n = str(counter(footnote).at(original.location()).first())
      let id = "fn-" + n
      html.sup(class: "footnote-ref", html.a(href: "#" + id, n))
      if not repeated {
        html.span(class: "marginnote", id: id, it.body)
      }
    } else {
      it
    }
  }
  content
}
