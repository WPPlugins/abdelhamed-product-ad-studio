/**
 * Reads bootstrap config from #apas-app data-config attribute (zero JS globals).
 */

/**
 * Parse and return screen bootstrap config.
 *
 * @return {Object} Config payload.
 */
export function readScreenConfig() {
	const el =
		typeof document !== 'undefined'
			? document.getElementById( 'apas-app' )
			: null;
	if ( ! el ) {
		return {
			screen: 'catalog',
			productId: 0,
			initialIds: '',
			status: 'all',
			onboarding: false,
			isRtl: false,
			locale: 'en_US',
			adminUrl: '',
			restBase: '',
			nonce: '',
			assetsUrl: '',
			fonts: [],
			elements: {},
		};
	}

	try {
		const parsed = JSON.parse( el.getAttribute( 'data-config' ) || '{}' );
		return {
			screen: el.getAttribute( 'data-screen' ) || 'catalog',
			productId: 0,
			initialIds: '',
			status: 'all',
			onboarding: false,
			isRtl: false,
			locale: 'en_US',
			adminUrl: '',
			restBase: '',
			nonce: '',
			assetsUrl: '',
			fonts: [],
			elements: {},
			...parsed,
		};
	} catch ( _err ) {
		return {
			screen: el.getAttribute( 'data-screen' ) || 'catalog',
			productId: 0,
			initialIds: '',
			status: 'all',
			onboarding: false,
			isRtl: false,
			locale: 'en_US',
			adminUrl: '',
			restBase: '',
			nonce: '',
			assetsUrl: '',
			fonts: [],
			elements: {},
		};
	}
}
