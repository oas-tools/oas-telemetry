const URL_PATH = "attributes.url.path"

export function openApiEndpointPatterns(paths: string[]) {
  return new Map(paths.map((path) => {
    const parts = path.split(/(\{[^{}/]+\})/)
    if (parts.length === 1) return [path, null] as const

    const source = parts.map((part, index) =>
      index % 2 === 1 ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    ).join("")

    return [path, new RegExp(`^${source}$`)] as const
  }))
}

export function spanEndpointOptions(observedPaths: string[], openApiPaths: Map<string, RegExp | null>) {
  const patterns = Array.from(openApiPaths.values()).filter((pattern) => pattern !== null)
  const options = new Set(openApiPaths.keys())
  for (const path of observedPaths) {
    if (path && !patterns.some((pattern) => pattern.test(path))) {
      options.add(path)
    }
  }
  return Array.from(options).sort()
}

export function spanEndpointQuery(selectedPaths: string[], openApiPaths: Map<string, RegExp | null>) {
  const exactPaths = selectedPaths.filter((path) => !openApiPaths.get(path))
  const templateMatches = selectedPaths.flatMap((path) => {
    const pattern = openApiPaths.get(path)
    return pattern ? [{ [URL_PATH]: { $regex: pattern.source } }] : []
  })

  if (!templateMatches.length) {
    return { [URL_PATH]: { $in: exactPaths } }
  }

  // OpenAPI gives literal paths precedence over templates such as /users/{id}.
  const literalPaths = Array.from(openApiPaths.keys()).filter((path) => openApiPaths.get(path) === null)
  const templateQuery = { [URL_PATH]: { $nin: literalPaths }, $or: templateMatches }
  return exactPaths.length
    ? { $or: [{ [URL_PATH]: { $in: exactPaths } }, templateQuery] }
    : templateQuery
}
