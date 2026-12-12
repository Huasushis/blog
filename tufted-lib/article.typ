#import "/config.typ": template, tufted

// Single source for the HTML title, article header and Python indexes.
#let article(post, body) = {
  show: template.with(
    title: post.title,
    description: post.at("description", default: ""),
    date: str(post.date),
    updated: auto,
  )
  heading(level: 1, post.title)
  body
}
