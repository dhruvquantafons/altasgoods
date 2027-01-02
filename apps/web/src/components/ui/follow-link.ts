import type { MouseEvent } from "react";

/**
 * Whether a click inside a menu or drawer followed a link, so it should close.
 * Watching the path is not enough: a link may change only the query (one
 * search to another) or lead to the page that is already open.
 */
export const followsLink = (e: MouseEvent<HTMLElement>) => !!(e.target as Element).closest("a");
