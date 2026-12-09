/**
 * Turns a preview `slug` into a path on this site, so the preview routes can
 * only ever redirect back onto the site itself.
 *
 * Only the pathname and query survive. An absolute or protocol-relative value
 * (`https://other.example/x`, `//other.example/x`, `@other.example`) keeps just
 * its path, and leading slashes are collapsed so the result can't be read as
 * protocol-relative.
 *
 * @param preview "1" to add `?preview=1`; omit it to remove any `preview` param.
 */
export const sameOriginPath = (slug: string | null | undefined, preview?: "1"): string => {
	const url = new URL(slug || "/", "https://site.invalid")
	if (preview) url.searchParams.set("preview", preview)
	else url.searchParams.delete("preview")
	return "/" + url.pathname.replace(/^\/+/, "") + url.search
}
