/**
 * Color utilities, WCAG contrast calculation, and token resolution.
 */

/**
 * Parse a 3- or 6-digit hex color string into RGB components.
 *
 * @param {string} hex Hex string (with or without leading #).
 * @return {{r: number, g: number, b: number}|null} RGB object or null.
 */
export function parseHex( hex ) {
	if ( typeof hex !== 'string' ) {
		return null;
	}

	const cleaned = hex.trim().replace( /^#/, '' );
	if ( /^[0-9a-fA-F]{3}$/.test( cleaned ) ) {
		return {
			r: parseInt( cleaned[ 0 ] + cleaned[ 0 ], 16 ),
			g: parseInt( cleaned[ 1 ] + cleaned[ 1 ], 16 ),
			b: parseInt( cleaned[ 2 ] + cleaned[ 2 ], 16 ),
		};
	}

	if ( /^[0-9a-fA-F]{6}$/.test( cleaned ) ) {
		return {
			r: parseInt( cleaned.slice( 0, 2 ), 16 ),
			g: parseInt( cleaned.slice( 2, 4 ), 16 ),
			b: parseInt( cleaned.slice( 4, 6 ), 16 ),
		};
	}

	return null;
}

/**
 * Convert RGB channels (0-255) to a normalized #RRGGBB string.
 *
 * @param {number} r Red channel.
 * @param {number} g Green channel.
 * @param {number} b Blue channel.
 * @return {string} Uppercase hex string.
 */
export function rgbToHex( r, g, b ) {
	const clamp = ( n ) => Math.max( 0, Math.min( 255, Math.round( n ) ) );
	return (
		'#' +
		[ clamp( r ), clamp( g ), clamp( b ) ]
			.map( ( v ) => v.toString( 16 ).padStart( 2, '0' ) )
			.join( '' )
			.toUpperCase()
	);
}

/**
 * Compute WCAG 2.1 relative luminance for a hex color.
 *
 * @param {string} hex Hex color.
 * @return {number} Luminance in [0, 1].
 */
export function relativeLuminance( hex ) {
	const rgb = parseHex( hex );
	if ( ! rgb ) {
		return 0;
	}

	const toLinear = ( channel ) => {
		const s = channel / 255;
		return s <= 0.03928
			? s / 12.92
			: Math.pow( ( s + 0.055 ) / 1.055, 2.4 );
	};

	return (
		0.2126 * toLinear( rgb.r ) +
		0.7152 * toLinear( rgb.g ) +
		0.0722 * toLinear( rgb.b )
	);
}

/**
 * Compute WCAG 2.1 contrast ratio between two hex colors.
 *
 * @param {string} fgHex Foreground hex color.
 * @param {string} bgHex Background hex color.
 * @return {number} Contrast ratio in [1, 21].
 */
export function contrastRatio( fgHex, bgHex ) {
	const l1 = relativeLuminance( fgHex );
	const l2 = relativeLuminance( bgHex );
	const lighter = Math.max( l1, l2 );
	const darker = Math.min( l1, l2 );
	return ( lighter + 0.05 ) / ( darker + 0.05 );
}

/**
 * Lighten a hex color by mixing toward white.
 *
 * @param {string} hex    Base hex color.
 * @param {number} amount Mix ratio in [0, 1].
 * @return {string} Lightened hex color.
 */
export function lightenColor( hex, amount = 0.82 ) {
	const rgb = parseHex( hex );
	if ( ! rgb ) {
		return '#F4F4F6';
	}

	return rgbToHex(
		rgb.r + ( 255 - rgb.r ) * amount,
		rgb.g + ( 255 - rgb.g ) * amount,
		rgb.b + ( 255 - rgb.b ) * amount
	);
}

/**
 * Darken a hex color by mixing toward black.
 *
 * @param {string} hex    Base hex color.
 * @param {number} amount Mix ratio in [0, 1].
 * @return {string} Darkened hex color.
 */
export function darkenColor( hex, amount = 0.25 ) {
	const rgb = parseHex( hex );
	if ( ! rgb ) {
		return '#1B1B1B';
	}

	return rgbToHex(
		rgb.r * ( 1 - amount ),
		rgb.g * ( 1 - amount ),
		rgb.b * ( 1 - amount )
	);
}

/**
 * Pick the highest-contrast text color (dark vs light) for a given background.
 *
 * @param {string} bgHex    Background hex.
 * @param {string} darkHex  Candidate dark text hex.
 * @param {string} lightHex Candidate light text hex.
 * @return {string} Winning text hex.
 */
export function pickContrastText(
	bgHex,
	darkHex = '#141417',
	lightHex = '#FFFFFF'
) {
	const darkContrast = contrastRatio( darkHex, bgHex );
	const lightContrast = contrastRatio( lightHex, bgHex );
	return darkContrast >= lightContrast ? darkHex : lightHex;
}

/**
 * Convert a hex color to an rgba() CSS string.
 *
 * @param {string} hex   Hex color.
 * @param {number} alpha Alpha in [0, 1].
 * @return {string} CSS rgba string.
 */
export function hexToRgba( hex, alpha = 1 ) {
	const rgb = parseHex( hex );
	if ( ! rgb ) {
		return `rgba(0, 0, 0, ${ alpha })`;
	}
	return `rgba(${ rgb.r }, ${ rgb.g }, ${ rgb.b }, ${ alpha })`;
}

/**
 * Resolve a template color specification (token object or literal CSS color).
 *
 * @param {string|Object} colorSpec Token object or hex/rgba string.
 * @param {Object}        tokens    Resolved palette map.
 * @param {string}        fallback  Fallback hex color.
 * @return {string} CSS color value.
 */
export function resolveColorToken( colorSpec, tokens, fallback = '#1B1B1B' ) {
	if ( ! colorSpec ) {
		return fallback;
	}

	if ( typeof colorSpec === 'string' ) {
		if ( tokens && tokens[ colorSpec ] ) {
			return tokens[ colorSpec ];
		}
		return colorSpec;
	}

	if ( typeof colorSpec === 'object' ) {
		let base = fallback;
		if ( colorSpec.type === 'token' && colorSpec.value ) {
			base = ( tokens && tokens[ colorSpec.value ] ) || fallback;
		} else if ( colorSpec.value ) {
			base = colorSpec.value;
		}

		if ( typeof colorSpec.alpha === 'number' && colorSpec.alpha < 1 ) {
			return hexToRgba( base, colorSpec.alpha );
		}

		return base;
	}

	return fallback;
}

/**
 * Build the merged color token map from brand kit, style preset, and product colors.
 *
 * @param {Object} brandKit      Store brand kit.
 * @param {Object} style         Active style preset.
 * @param {Object} productColors Extracted product dominant colors.
 * @return {Object} Flat token map.
 */
export function buildColorTokens( brandKit, style, productColors ) {
	const brandColors = ( brandKit && brandKit.colors ) || {};
	const styleColors = ( style && style.colors ) || {};

	const merged = {
		primary: styleColors.primary || brandColors.primary || '#E4572E',
		secondary: styleColors.secondary || brandColors.secondary || '#17BEBB',
		accent: styleColors.accent || brandColors.accent || '#FFC914',
		surface: styleColors.surface || brandColors.surface || '#FFFFFF',
		surfaceAlt:
			styleColors.surfaceAlt ||
			lightenColor(
				styleColors.surface || brandColors.surface || '#FFFFFF',
				0.04
			),
		text: styleColors.text || brandColors.text || '#1B1B1B',
		textMuted: styleColors.textMuted || '#5A606B',
		text_on_primary:
			styleColors.text_on_primary ||
			brandColors.text_on_primary ||
			'#FFFFFF',
	};

	// Enforce readable contrast on primary & accent dynamically.
	if ( contrastRatio( merged.text_on_primary, merged.primary ) < 3.0 ) {
		merged.text_on_primary = pickContrastText( merged.primary );
	}
	merged.text_on_accent = pickContrastText( merged.accent );
	merged.text_on_surface = pickContrastText(
		merged.surface,
		merged.text,
		'#FFFFFF'
	);

	const dominant =
		( productColors && productColors.dominant ) || merged.primary;
	const dominantSoft =
		( productColors && productColors.dominantSoft ) ||
		lightenColor( dominant, 0.84 );

	merged[ 'product.dominant' ] = dominant;
	merged[ 'product.dominantSoft' ] = dominantSoft;
	merged[ 'product.contrastText' ] = pickContrastText( dominant );
	merged[ 'product.softContrastText' ] = pickContrastText( dominantSoft );

	return merged;
}
