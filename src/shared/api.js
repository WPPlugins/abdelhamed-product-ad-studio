import apiFetch from '@wordpress/api-fetch';

/**
 * Authenticated same-origin image loader preventing Canvas2D tainting.
 * Fetches protected REST proxy images with X-WP-Nonce into cached Blob URLs.
 *
 * @param {string} nonce WordPress REST nonce.
 * @return {Function} Async image loader compatible with createEngine().
 */
export function createAuthenticatedImageLoader( nonce ) {
	const cache = new Map();

	return function loadImage( src ) {
		if ( ! src ) {
			return Promise.resolve( null );
		}
		if ( typeof src === 'object' && 'width' in src ) {
			return Promise.resolve( src );
		}

		const key = String( src );
		if ( cache.has( key ) ) {
			return cache.get( key );
		}

		const promise = ( async () => {
			try {
				let loadUrl = key;
				let objectUrl = null;

				if ( key.includes( '/apas/v1/image/' ) ) {
					const res = await window.fetch( key, {
						credentials: 'same-origin',
						headers: nonce ? { 'X-WP-Nonce': nonce } : {},
					} );
					if ( ! res.ok ) {
						return null;
					}
					const blob = await res.blob();
					objectUrl = URL.createObjectURL( blob );
					loadUrl = objectUrl;
				}

				return await new Promise( ( resolve ) => {
					const img = new window.Image();
					img.crossOrigin = 'anonymous';
					img.onload = () => {
						if ( objectUrl ) {
							URL.revokeObjectURL( objectUrl );
						}
						resolve( img );
					};
					img.onerror = () => {
						if ( objectUrl ) {
							URL.revokeObjectURL( objectUrl );
						}
						resolve( null );
					};
					img.src = loadUrl;
				} );
			} catch ( _err ) {
				return null;
			}
		} )();

		cache.set( key, promise );
		return promise;
	};
}

export function fetchBrandKit() {
	return apiFetch( { path: '/apas/v1/brand-kit' } );
}

export function saveBrandKit( payload ) {
	return apiFetch( {
		path: '/apas/v1/brand-kit',
		method: 'POST',
		data: payload,
	} );
}

export function fetchSettings() {
	return apiFetch( { path: '/apas/v1/settings' } );
}

export function saveSettings( payload ) {
	return apiFetch( {
		path: '/apas/v1/settings',
		method: 'POST',
		data: payload,
	} );
}

export function fetchTemplates() {
	return apiFetch( { path: '/apas/v1/templates' } );
}

export function saveCustomTemplate( template ) {
	return apiFetch( {
		path: '/apas/v1/templates',
		method: 'POST',
		data: template,
	} );
}

export function deleteCustomTemplate( postId ) {
	return apiFetch( {
		path: `/apas/v1/templates/${ postId }`,
		method: 'DELETE',
	} );
}

export function fetchProduct( productId, variationId = 0 ) {
	const query = variationId ? `?variation_id=${ variationId }` : '';
	return apiFetch( { path: `/apas/v1/products/${ productId }${ query }` } );
}

export function fetchProductsList( params = {} ) {
	const qs = new URLSearchParams();
	Object.entries( params ).forEach( ( [ k, v ] ) => {
		if ( v !== undefined && v !== null && v !== '' ) {
			qs.set( k, String( v ) );
		}
	} );
	const suffix = qs.toString() ? `?${ qs.toString() }` : '';
	return apiFetch( { path: `/apas/v1/products${ suffix }` } );
}

export function fetchCreatives( productId ) {
	return apiFetch( {
		path: `/apas/v1/creatives?product_id=${ productId }`,
	} );
}

export function deleteCreative( attachmentId ) {
	return apiFetch( {
		path: `/apas/v1/creatives/${ attachmentId }`,
		method: 'DELETE',
	} );
}

export function uploadCreative( blob, filename, meta ) {
	const form = new FormData();
	form.append( 'file', blob, filename );
	Object.entries( meta ).forEach( ( [ key, value ] ) => {
		if ( value !== undefined && value !== null ) {
			form.append( key, String( value ) );
		}
	} );
	return apiFetch( {
		path: '/apas/v1/creatives',
		method: 'POST',
		body: form,
	} );
}

export function uploadCatalogSet( itemId, blobsByRatio, meta ) {
	const form = new FormData();
	const fieldMap = {
		'1:1': 'file_1x1',
		'4:5': 'file_4x5',
		'9:16': 'file_9x16',
	};
	Object.entries( blobsByRatio ).forEach( ( [ ratio, entry ] ) => {
		if ( entry && entry.blob && fieldMap[ ratio ] ) {
			form.append( fieldMap[ ratio ], entry.blob, entry.filename );
		}
	} );
	Object.entries( meta ).forEach( ( [ key, value ] ) => {
		if ( value !== undefined && value !== null ) {
			form.append( key, String( value ) );
		}
	} );
	return apiFetch( {
		path: `/apas/v1/catalog/${ itemId }`,
		method: 'POST',
		body: form,
	} );
}
