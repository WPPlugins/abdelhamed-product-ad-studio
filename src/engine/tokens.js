/**
 * Text direction, BiDi isolation, Arabic-Indic numerals, price formatting,
 * and template variable interpolation.
 */

const ARABIC_INDIC_DIGITS = [
	'٠',
	'١',
	'٢',
	'٣',
	'٤',
	'٥',
	'٦',
	'٧',
	'٨',
	'٩',
];
const ARABIC_STRONG_REGEX =
	/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN_STRONG_REGEX = /[A-Za-z]/;

/**
 * Convert ASCII digits (0-9) in a string to Arabic-Indic digits.
 *
 * @param {string|number} value Input value.
 * @return {string} Converted string.
 */
export function toArabicIndicNumerals( value ) {
	return String( value ).replace(
		/[0-9]/g,
		( digit ) => ARABIC_INDIC_DIGITS[ Number( digit ) ]
	);
}

/**
 * Convert Arabic-Indic digits back to ASCII digits when needed.
 *
 * @param {string|number} value Input value.
 * @return {string} ASCII-digit string.
 */
export function toLatinNumerals( value ) {
	return String( value ).replace( /[\u0660-\u0669]/g, ( ch ) =>
		String( ch.charCodeAt( 0 ) - 0x0660 )
	);
}

/**
 * Format a numeric value using WooCommerce store formatting settings.
 *
 * @param {number|string} amount      Raw numeric price.
 * @param {Object}        priceFormat WooCommerce price format settings.
 * @param {string}        numerals    'latin' or 'arabic'.
 * @return {string} Formatted price string.
 */
export function formatPrice( amount, priceFormat = {}, numerals = 'latin' ) {
	const numeric = Number( amount );
	if ( ! Number.isFinite( numeric ) ) {
		return '';
	}

	const decimals =
		typeof priceFormat.decimals === 'number' ? priceFormat.decimals : 2;
	const decimalSep =
		typeof priceFormat.decimal_sep === 'string'
			? priceFormat.decimal_sep
			: '.';
	const thousandSep =
		typeof priceFormat.thousand_sep === 'string'
			? priceFormat.thousand_sep
			: ',';
	const symbol =
		typeof priceFormat.currency_symbol === 'string'
			? priceFormat.currency_symbol
			: '';
	const position = priceFormat.currency_pos || 'right_space';

	const fixed = Math.abs( numeric ).toFixed( decimals );
	const [ intPart, decPart ] = fixed.split( '.' );
	const groupedInt = intPart.replace( /\B(?=(\d{3})+(?!\d))/g, thousandSep );
	let formattedNumber =
		decimals > 0 && decPart !== undefined
			? `${ groupedInt }${ decimalSep }${ decPart }`
			: groupedInt;

	if ( numeric < 0 ) {
		formattedNumber = `-${ formattedNumber }`;
	}

	if ( numerals === 'arabic' ) {
		formattedNumber = toArabicIndicNumerals( formattedNumber );
	}

	if ( ! symbol ) {
		return formattedNumber;
	}

	switch ( position ) {
		case 'left':
			return `${ symbol }${ formattedNumber }`;
		case 'left_space':
			return `${ symbol } ${ formattedNumber }`;
		case 'right':
			return `${ formattedNumber }${ symbol }`;
		case 'right_space':
		default:
			return `${ formattedNumber } ${ symbol }`;
	}
}

/**
 * Detect text direction by the first strong directional character.
 *
 * @param {string} text Text string.
 * @return {'rtl'|'ltr'} Detected writing direction.
 */
export function detectTextDirection( text ) {
	if ( typeof text !== 'string' ) {
		return 'ltr';
	}

	for ( let i = 0; i < text.length; i++ ) {
		const ch = text[ i ];
		if ( ARABIC_STRONG_REGEX.test( ch ) ) {
			return 'rtl';
		}
		if ( LATIN_STRONG_REGEX.test( ch ) ) {
			return 'ltr';
		}
	}

	return 'ltr';
}

/**
 * Apply Unicode Bidirectional Isolates (LRI/PDI) to embedded Latin words,
 * signed percentages (-30%), and model numbers inside RTL strings so Canvas2D
 * renders mixed Arabic/Latin text in logical reading order without flipping signs.
 *
 * @param {string} text Input text.
 * @param {string} dir  Resolved direction ('rtl' or 'ltr').
 * @return {string} Safely isolated text for Canvas2D fillText.
 */
export function isolateMixedBiDi( text, dir ) {
	if ( typeof text !== 'string' || ! text ) {
		return '';
	}

	// Isolate standalone signed percentages or numbers (e.g. -30%, +15%) regardless of direction.
	if ( dir === 'rtl' ) {
		const LRI = '\u2066';
		const PDI = '\u2069';

		// Wrap Latin product names/codes (e.g. "iPhone 15 Pro Max 256GB") and signed numbers ("-30%").
		return text.replace(
			/([+-]?(?:[0-9\u0660-\u0669]+(?:[.,][0-9\u0660-\u0669]+)?%|[A-Za-z][A-Za-z0-9._+-]*(?:\s+[A-Za-z0-9._+-]+)*))/g,
			`${ LRI }$1${ PDI }`
		);
	}

	return text;
}

/**
 * Resolve a dotted/bracketed variable path against a context object.
 * Supports paths like "product.title", "product.gallery[0]", "brand.cta".
 *
 * @param {Object} context Data context.
 * @param {string} path    Variable path.
 * @return {*} Resolved value or undefined.
 */
export function resolvePath( context, path ) {
	if ( ! context || typeof path !== 'string' ) {
		return undefined;
	}

	const segments = path
		.trim()
		.replace( /\[(\d+)\]/g, '.$1' )
		.split( '.' )
		.filter( Boolean );

	let current = context;
	for ( const segment of segments ) {
		if (
			current === null ||
			current === undefined ||
			typeof current !== 'object'
		) {
			return undefined;
		}
		if ( ! Object.prototype.hasOwnProperty.call( current, segment ) ) {
			return undefined;
		}
		current = current[ segment ];
	}

	return current;
}

/**
 * Interpolate {{variable.path}} placeholders inside a string.
 *
 * @param {string} templateString Raw string with optional placeholders.
 * @param {Object} context        Data context.
 * @param {string} numerals       'latin' or 'arabic'.
 * @return {string} Interpolated string.
 */
export function interpolateText( templateString, context, numerals = 'latin' ) {
	if ( typeof templateString !== 'string' ) {
		return '';
	}

	const NUMBER_PATHS = new Set( [
		'product.discount_percent',
		'product.stock',
		'product.review_count',
		'product.rating',
	] );

	return templateString.replace(
		/\{\{\s*([^}]+?)\s*\}\}/g,
		( _, rawPath ) => {
			const path = rawPath.trim();
			const value = resolvePath( context, path );
			if ( value === null || value === undefined ) {
				return '';
			}
			const str = String( value );
			if ( numerals === 'arabic' && NUMBER_PATHS.has( path ) ) {
				return toArabicIndicNumerals( str );
			}
			return str;
		}
	);
}

/**
 * Evaluate a layer's visibleIf expression against context.
 *
 * @param {string|undefined} expr    Variable path, optionally prefixed with !.
 * @param {Object}           context Data context.
 * @return {boolean} Whether the layer should render.
 */
export function evaluateVisibleIf( expr, context ) {
	if ( ! expr ) {
		return true;
	}

	const trimmed = String( expr ).trim();
	if ( trimmed.startsWith( '!' ) ) {
		return ! evaluateVisibleIf( trimmed.slice( 1 ), context );
	}

	const value = resolvePath( context, trimmed );
	if ( Array.isArray( value ) ) {
		return value.length > 0;
	}
	return Boolean( value );
}

/**
 * Check whether a template's required variables are all satisfied.
 *
 * @param {string[]} requires Array of required variable paths.
 * @param {Object}   context  Data context.
 * @return {boolean} True when all requirements are present and truthy.
 */
export function meetsTemplateRequirements( requires, context ) {
	if ( ! Array.isArray( requires ) || requires.length === 0 ) {
		return true;
	}

	return requires.every( ( path ) => evaluateVisibleIf( path, context ) );
}
