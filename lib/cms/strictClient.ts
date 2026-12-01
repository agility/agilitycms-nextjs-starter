import "server-only";

/**
 * Make an Agility Fetch API client tell "not found" apart from "failed".
 *
 * The SDK's makeRequest (@agility/content-fetch 2.x and 3.x) swallows every error: a 404, a 5xx,
 * a timeout and a network failure all come back as `undefined`. A page then renders as "not found"
 * (or with an empty list), and with ISR or a data cache that result is kept for the whole
 * revalidate window: one failed request under load becomes a cached 404.
 *
 * This replaces makeRequest on the client: a 404 still returns `undefined`, anything else THROWS,
 * so the render fails with an error that is not cached and the next request retries. It honours
 * `config.fetchConfig` (cache tags and revalidate) exactly as the SDK does, read at request time,
 * and preview requests are never cached.
 */

type ReqConfig = { baseURL: string; url: string; headers?: Record<string, string> }
type Client = { config: { fetchConfig?: Record<string, unknown>; isPreview?: boolean | string }; makeRequest: (req: ReqConfig) => Promise<unknown> }

export const strictClient = <T,>(client: T): T => {
	const c = client as unknown as Client

	c.makeRequest = async (req: ReqConfig) => {
		const init: RequestInit & Record<string, unknown> = {
			...(c.config.fetchConfig ?? {}),
			method: "GET",
			headers: { ...req.headers, "Content-Type": "application/json", Accept: "application/json" },
		}
		// same test as the SDK's own makeRequest
		if (c.config.isPreview) {
			init.cache = "no-store"
			delete init.next
		}
		const res = await fetch(`${req.baseURL}${req.url}`, init)
		if (res.status === 404) return undefined
		if (!res.ok) throw new Error(`Agility Fetch API ${res.status} ${res.statusText} for ${req.url}`)
		return res.json()
	}
	return client
}
