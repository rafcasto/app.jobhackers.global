/** An application's page, or a place inside it: /pipeline/{id}[/{section}[/{tool}]]. */
export const appHref = (id: string, ...rest: string[]) => ["/pipeline", encodeURIComponent(id), ...rest].join("/");
