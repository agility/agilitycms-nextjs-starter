import "server-only";

import agility, { ApiClientInstance } from '@agility/content-fetch'
import { draftMode } from 'next/headers';



const getAgilitySDK = async () => {

	//get the preview data
	const isDevelopmentMode = process.env.NODE_ENV === "development"
	const { isEnabled:isDraftMode} = await draftMode()
	const isPreview = isDevelopmentMode || isDraftMode

	const apiKey = isPreview ? process.env.AGILITY_API_PREVIEW_KEY : process.env.AGILITY_API_FETCH_KEY

	//throwOnError: a 404 still returns undefined, but a failed request (5xx, timeout, network error,
	//a body that isn't JSON) throws a FetchApiError instead of looking like "not found". The render
	//fails with an error that isn't cached, and the next request tries again.
	return agility.getApi({
		guid: process.env.AGILITY_GUID,
		apiKey,
		isPreview,
		throwOnError: true,
	});



}

export default getAgilitySDK