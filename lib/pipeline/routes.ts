/** An application's page, or a place inside it: /pipeline/tracker/{id}[/{section}[/{tool}]]. */
export const appHref = (id: string, ...rest: string[]) => ["/pipeline/tracker", encodeURIComponent(id), ...rest].join("/");
