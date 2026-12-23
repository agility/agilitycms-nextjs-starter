import { createHmac, timingSafeEqual } from "crypto"

/** How far a webhook's timestamp may be from the server's clock, in seconds. */
const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60

/**
 * Read an Agility CMS webhook request, checking its signature when a secret is configured.
 *
 * Agility's secure webhook delivery follows the Standard Webhooks spec
 * (https://www.standardwebhooks.com): `webhook-id`, `webhook-timestamp` and `webhook-signature`
 * headers, and an HMAC-SHA256 over `${id}.${timestamp}.${rawBody}` keyed with the webhook's
 * `whsec_...` secret. The signature is over the exact bytes sent, so the raw body is read
 * before it is parsed.
 *
 * Set the secret in the environment variable named by `secretEnvName`. When it is not set,
 * requests are accepted without a signature, as before. When it is set, every request must
 * carry a valid, recent signature. While a secret is being rolled, Agility sends several
 * space-separated signatures and any one that matches is enough.
 *
 * On failure, return `response` from the route as it is. Agility counts any 2xx as delivered,
 * so a rejected request shows in the webhook's delivery history.
 */
export async function readAgilityWebhook<T>(
	req: Request,
	secretEnvName: string
): Promise<{ ok: true; body: T } | { ok: false; response: Response }> {
	const rawBody = await req.text()
	const secret = process.env[secretEnvName]

	if (secret && !isValidSignature(req.headers, rawBody, secret)) {
		console.warn(`Rejected a webhook request with a missing or invalid signature (webhook-id: ${req.headers.get("webhook-id") || "none"})`)
		return { ok: false, response: new Response("Invalid signature", { status: 401 }) }
	}

	try {
		return { ok: true, body: JSON.parse(rawBody) as T }
	} catch {
		return { ok: false, response: new Response("Invalid JSON", { status: 400 }) }
	}
}

const isValidSignature = (headers: Headers, rawBody: string, secret: string): boolean => {
	const id = headers.get("webhook-id")
	const timestamp = headers.get("webhook-timestamp")
	const signatureHeader = headers.get("webhook-signature")
	if (!id || !timestamp || !signatureHeader) return false

	const sentAt = Number(timestamp)
	if (!Number.isInteger(sentAt)) return false
	if (Math.abs(Math.floor(Date.now() / 1000) - sentAt) > TIMESTAMP_TOLERANCE_SECONDS) return false

	const key = new Uint8Array(Buffer.from(secret.startsWith("whsec_") ? secret.slice("whsec_".length) : secret, "base64"))
	const expected = new Uint8Array(createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest())

	// The header holds one or more "v1,<base64 signature>" entries separated by spaces.
	return signatureHeader.split(" ").some((entry) => {
		const [version, signature] = entry.split(",", 2)
		if (version !== "v1" || !signature) return false
		const given = new Uint8Array(Buffer.from(signature, "base64"))
		return given.length === expected.length && timingSafeEqual(given, expected)
	})
}
