/**
 * Translatable dynamic copy helpers for templates and A/B ad-pack text export.
 * Never hardcoded inside template JSON (SPEC.md §6.1).
 */

import { formatPrice, toArabicIndicNumerals } from '../engine/tokens';

/**
 * Build localized `copy.*` strings from product data and locale.
 *
 * @param {Object} product  Product payload.
 * @param {Object} brandKit Brand kit config.
 * @param {string} locale   'ar' or 'en'.
 * @return {Object} Copy dictionary.
 */
export function buildCopy( product = {}, brandKit = {}, locale = 'en' ) {
	const isAr = String( locale ).toLowerCase().startsWith( 'ar' );
	const numerals = brandKit.numerals || 'latin';
	const fmt = ( num ) =>
		numerals === 'arabic' ? toArabicIndicNumerals( num ) : String( num );

	const discountAmount =
		product.discount_amount > 0
			? formatPrice(
					product.discount_amount,
					product.price_format || {},
					numerals
			  )
			: '';

	let save = '';
	if ( discountAmount ) {
		save = isAr ? `وفّر ${ discountAmount }` : `Save ${ discountAmount }`;
	}

	const stock = Number( product.stock );
	let lastItems = '';
	if ( Number.isFinite( stock ) && stock > 0 && stock <= 10 ) {
		lastItems = isAr
			? `آخر ${ fmt( stock ) } قطع`
			: `Only ${ fmt( stock ) } left`;
	}

	let saleEnds = '';
	if ( product.sale_ends ) {
		saleEnds = isAr
			? `ينتهي العرض: ${ product.sale_ends }`
			: `Ends ${ product.sale_ends }`;
	}

	const reviewCount = Number( product.review_count || 0 );
	let ratingLabel = '';
	if ( product.rating && reviewCount > 0 ) {
		ratingLabel = isAr
			? `${ fmt( product.rating ) } (${ fmt( reviewCount ) } تقييم)`
			: `${ fmt( product.rating ) } (${ fmt( reviewCount ) } reviews)`;
	}

	return {
		save,
		last_items: lastItems,
		sale_ends: saleEnds,
		rating_label: ratingLabel,
		cod: isAr ? 'الدفع عند الاستلام' : 'Cash on delivery',
		free_shipping: isAr ? 'شحن مجاني' : 'Free shipping',
		returns: isAr ? 'استرجاع سهل' : 'Easy returns',
		warranty: isAr ? 'ضمان أصلي' : 'Warranty',
		chat_prompt: isAr ? 'راسلنا للطلب السريع' : 'Message to order',
		coupon_prefix: isAr ? 'كود الخصم' : 'Use code',
		variants_note: isAr ? 'متوفر بعدة ألوان' : 'Multiple colors',
	};
}

/**
 * Generate ready-to-paste bilingual ad copy variants for A/B Test ZIP packs.
 *
 * @param {Object} product  Product payload.
 * @param {Object} brandKit Brand kit config.
 * @param {Object} promo    Optional promo {code}.
 * @param {string} locale   'ar' or 'en'.
 * @return {string} Formatted text document.
 */
export function buildAdCopyText(
	product = {},
	brandKit = {},
	promo = {},
	locale = 'ar'
) {
	const isAr = String( locale ).toLowerCase().startsWith( 'ar' );
	const copy = buildCopy( product, brandKit, locale );
	const price = formatPrice(
		product.price,
		product.price_format || {},
		brandKit.numerals || 'latin'
	);
	const regular = formatPrice(
		product.regular_price,
		product.price_format || {},
		brandKit.numerals || 'latin'
	);
	const cta =
		( brandKit.cta && brandKit.cta[ isAr ? 'ar' : 'en' ] ) || 'Shop now';
	let promoLine = '';
	if ( promo && promo.code ) {
		promoLine = isAr
			? `🎁 استخدم كود الخصم: ${ promo.code }`
			: `🎁 Use promo code: ${ promo.code }`;
	}

	const lines = isAr
		? [
				`=== نصوص إعلانية جاهزة لاختبار A/B — ${
					product.title || ''
				} ===`,
				'',
				'--- الزاوية 1: السعر والعرض ---',
				`${ product.short_title || product.title || '' }`,
				product.on_sale
					? `الآن بسعر ${ price } بدلاً من ${ regular } (${ copy.save } — خصم ${ product.discount_percent }%).`
					: `متوفر الآن بسعر ${ price }.`,
				promoLine,
				`${ cta }: ${ product.permalink || '' }`,
				'',
				'--- الزاوية 2: الثقة وتقييم العملاء ---',
				product.review && product.review.text
					? `"${ product.review.text }" — ${
							product.review.first_name || 'عميل'
					  }`
					: `اختيار العملاء الأول! ${ copy.rating_label }`,
				`${
					product.short_title || product.title || ''
				} بسعر ${ price }.`,
				`${ cta }: ${ product.permalink || '' }`,
				'',
				'--- الزاوية 3: الندرة والطلب السريع ---',
				copy.last_items
					? `⚡ ${ copy.last_items } — لا تفوّت الفرصة!`
					: '⚡ كمية محدودة لفترة قصيرة!',
				`${ product.short_title || product.title || '' } — ${ price }`,
				promoLine,
				`${ cta }: ${ product.permalink || '' }`,
		  ]
		: [
				`=== Ready-to-Use A/B Ad Copy — ${ product.title || '' } ===`,
				'',
				'--- Angle 1: Price & Offer ---',
				`${ product.short_title || product.title || '' }`,
				product.on_sale
					? `Now ${ price } (was ${ regular } — ${ copy.save }, ${ product.discount_percent }% off).`
					: `Available now for ${ price }.`,
				promoLine,
				`${ cta }: ${ product.permalink || '' }`,
				'',
				'--- Angle 2: Social Proof ---',
				product.review && product.review.text
					? `"${ product.review.text }" — ${
							product.review.first_name || 'Customer'
					  }`
					: `Customer favorite! ${ copy.rating_label }`,
				`${
					product.short_title || product.title || ''
				} for ${ price }.`,
				`${ cta }: ${ product.permalink || '' }`,
				'',
				'--- Angle 3: Urgency ---',
				copy.last_items
					? `⚡ ${ copy.last_items } — order before it sells out!`
					: '⚡ Limited availability!',
				`${ product.short_title || product.title || '' } — ${ price }`,
				promoLine,
				`${ cta }: ${ product.permalink || '' }`,
		  ];

	return lines.filter( ( line ) => line !== undefined ).join( '\n' );
}

/**
 * Build deterministic export filename per SPEC.md §7.4.
 *
 * @param {Object} params Filename parameters.
 * @return {string} Safe file name.
 */
export function buildCreativeFilename( params = {} ) {
	const {
		productSlug = 'product',
		templateId = 'creative',
		style = 'bold-sale',
		ratio = '1:1',
		extension = 'jpg',
		date = new Date(),
	} = params;
	const safeSlug =
		String( productSlug )
			.toLowerCase()
			.replace( /[^a-z0-9-_]+/g, '-' )
			.replace( /^-+|-+$/g, '' ) || 'product';
	const ratioSlug = String( ratio ).replace( ':', 'x' );
	const yyyy = date.getFullYear();
	const mm = String( date.getMonth() + 1 ).padStart( 2, '0' );
	const dd = String( date.getDate() ).padStart( 2, '0' );
	return `${ safeSlug }_${ templateId }_${ style }_${ ratioSlug }_${ yyyy }-${ mm }-${ dd }.${ extension }`;
}
