export const APAS_SCREENS = Object.freeze( {
	catalog: {
		slug: 'apas-catalog',
		capability: 'manage_woocommerce',
	},
	'brand-kit': {
		slug: 'apas-brand-kit',
		capability: 'manage_woocommerce',
	},
	settings: {
		slug: 'apas-settings',
		capability: 'manage_woocommerce',
	},
	editor: {
		slug: 'apas-editor',
		capability: 'edit_products',
	},
} );

/**
 * Check whether a screen key is a known Abdelhamed Product Ad Studio admin screen.
 *
 * @param {string} screenKey Screen identifier from data-screen.
 * @return {boolean} True if recognized.
 */
export function isValidScreenKey( screenKey ) {
	return Object.prototype.hasOwnProperty.call( APAS_SCREENS, screenKey );
}
