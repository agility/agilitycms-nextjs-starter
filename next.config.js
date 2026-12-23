/**
 * Who may show this site in a frame. Agility CMS frames the site from
 * https://app.agilitycms.com for preview and Web Studio editing, so it must stay in the list.
 * To let another site frame yours, add its origin, e.g. "https://intranet.example.com".
 */
const frameAncestors = ["'self'", "https://app.agilitycms.com"]

/** @type {import('next').NextConfig} */
const nextConfig = {
	//output: "standalone", //this is only for next.js on Azure Static Web Apps...
	reactStrictMode: true,
	// swcMinify: true, //deprecated
	images: {
		remotePatterns: [
			{
				protocol: 'https',
				hostname: '*.aglty.io',
			},
		],
	},
	async headers() {
		return [
			{
				source: '/:path*',
				headers: [
					{
						key: 'Content-Security-Policy',
						value: `frame-ancestors ${frameAncestors.join(" ")}`,
					},
				],
			},
		]
	},
}

module.exports = nextConfig
