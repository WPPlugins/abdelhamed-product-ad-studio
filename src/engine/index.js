/**
 * Deterministic Canvas2D Ad Creative Renderer (SPEC.md §5).
 * No UI code inside this module — used identically by Editor, Social Export, and Catalog Studio.
 */

import { DEFAULT_BRAND_KIT, RATIOS } from './constants';
import {
	buildColorTokens,
	contrastRatio,
	hexToRgba,
	resolveColorToken,
} from './color';
import {
	analyzeImage,
	drawFittedImage,
	releaseCanvas,
	traceRoundedRect,
} from './imageOps';
import {
	computeFrameBox,
	mergeLayer,
	resolveFontSpec,
	resolveTextAlign,
} from './layout';
import { drawTextInBox } from './text';
import {
	detectTextDirection,
	evaluateVisibleIf,
	formatPrice,
	interpolateText,
	resolvePath,
} from './tokens';

/**
 * Load an SVG string recolored with `fillColor` into an HTMLImageElement.
 *
 * @param {string} svgText   Raw SVG markup.
 * @param {string} fillColor CSS color replacing currentColor.
 * @return {Promise<HTMLImageElement|null>} Loaded image.
 */
function loadColoredSvg( svgText, fillColor ) {
	return new Promise( ( resolve ) => {
		if ( typeof Image === 'undefined' || ! svgText ) {
			resolve( null );
			return;
		}
		const colored = svgText.replace( /currentColor/g, fillColor );
		const encoded = `data:image/svg+xml;charset=utf-8,${ encodeURIComponent(
			colored
		) }`;
		const img = new Image();
		img.onload = () => resolve( img );
		img.onerror = () => resolve( null );
		img.src = encoded;
	} );
}

/**
 * Default image loader: supports HTMLImageElement/Canvas objects directly,
 * data URLs, blob URLs, or same-origin URLs.
 *
 * @param {*} src Image source or loaded element.
 * @return {Promise<HTMLImageElement|HTMLCanvasElement|null>} Loaded element.
 */
function defaultImageLoader( src ) {
	if ( ! src ) {
		return Promise.resolve( null );
	}
	if (
		typeof src === 'object' &&
		( 'naturalWidth' in src || 'width' in src )
	) {
		return Promise.resolve( src );
	}
	if ( typeof Image === 'undefined' ) {
		return Promise.resolve( null );
	}
	return new Promise( ( resolve ) => {
		const img = new Image();
		img.crossOrigin = 'anonymous';
		img.onload = () => resolve( img );
		img.onerror = () => resolve( null );
		img.src = String( src );
	} );
}

/**
 * Hydrate product payload with formatted prices matching current Brand Kit numerals.
 *
 * @param {Object} product  Raw product payload.
 * @param {Object} brandKit Store brand kit.
 * @return {Object} Enriched product object.
 */
function enrichProduct( product = {}, brandKit = DEFAULT_BRAND_KIT ) {
	const numerals = brandKit.numerals || 'latin';
	const priceFormat = product.price_format || {};

	const priceFormatted =
		product.price !== undefined &&
		product.price !== null &&
		product.price !== ''
			? formatPrice( product.price, priceFormat, numerals )
			: product.price_formatted || '';

	const regularFormatted =
		product.regular_price !== undefined &&
		product.regular_price !== null &&
		product.regular_price !== ''
			? formatPrice( product.regular_price, priceFormat, numerals )
			: product.regular_price_formatted || '';

	const discountAmountFormatted =
		product.discount_amount > 0
			? formatPrice( product.discount_amount, priceFormat, numerals )
			: product.discount_amount_formatted || '';

	return {
		...product,
		price_formatted: priceFormatted,
		regular_price_formatted: regularFormatted,
		discount_amount_formatted: discountAmountFormatted,
	};
}

/**
 * Draw the canvas background (solid token, gradient, or split tone).
 *
 * @param {CanvasRenderingContext2D} ctx        Canvas context.
 * @param {Object}                   background Template background spec.
 * @param {Object}                   style      Style preset.
 * @param {Object}                   tokens     Resolved color tokens.
 * @param {number}                   width      Canvas width.
 * @param {number}                   height     Canvas height.
 * @return {string} Representative background hex for contrast checks.
 */
function drawBackground( ctx, background, style, tokens, width, height ) {
	const bgSpec = ( style && style.backgroundOverride ) ||
		background || { type: 'token', value: 'surface' };

	if ( bgSpec.type === 'gradient' ) {
		const angleRad = ( ( bgSpec.angle || 135 ) * Math.PI ) / 180;
		const dx = Math.cos( angleRad ) * width * 0.5;
		const dy = Math.sin( angleRad ) * height * 0.5;
		const grad = ctx.createLinearGradient(
			width / 2 - dx,
			height / 2 - dy,
			width / 2 + dx,
			height / 2 + dy
		);
		const fromColor = resolveColorToken(
			bgSpec.from,
			tokens,
			tokens.surface
		);
		const toColor = resolveColorToken( bgSpec.to, tokens, tokens.primary );
		grad.addColorStop( 0, fromColor );
		grad.addColorStop( 1, toColor );
		ctx.fillStyle = grad;
		ctx.fillRect( 0, 0, width, height );
		return fromColor;
	}

	const solid = resolveColorToken( bgSpec, tokens, tokens.surface );
	ctx.fillStyle = solid;
	ctx.fillRect( 0, 0, width, height );
	return solid;
}

/**
 * Draw subtle platform safe-zone & Meta overlay preview guides (editor-only, never exported).
 *
 * @param {CanvasRenderingContext2D} ctx      Canvas context.
 * @param {Object}                   template Template object.
 * @param {string}                   ratio    Active ratio.
 * @param {number}                   width    Canvas width.
 * @param {number}                   height   Canvas height.
 */
function drawSafeZoneOverlay( ctx, template, ratio, width, height ) {
	ctx.save();
	if ( template.safe_zones && template.safe_zones[ ratio ] ) {
		const sz = template.safe_zones[ ratio ];
		ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
		ctx.strokeStyle = 'rgba(220, 38, 38, 0.65)';
		ctx.setLineDash( [ 8, 6 ] );
		ctx.lineWidth = 2;

		if ( sz.top > 0 ) {
			const th = sz.top * height;
			ctx.fillRect( 0, 0, width, th );
			ctx.strokeRect( 1, 1, width - 2, th - 2 );
		}
		if ( sz.bottom > 0 ) {
			const bh = sz.bottom * height;
			ctx.fillRect( 0, height - bh, width, bh );
			ctx.strokeRect( 1, height - bh + 1, width - 2, bh - 2 );
		}
	}

	if ( template.meta_overlay_area ) {
		const m = template.meta_overlay_area;
		ctx.fillStyle = 'rgba(37, 99, 235, 0.16)';
		ctx.strokeStyle = 'rgba(37, 99, 235, 0.8)';
		ctx.setLineDash( [ 6, 4 ] );
		ctx.lineWidth = 2;
		ctx.fillRect( m.x * width, m.y * height, m.w * width, m.h * height );
		ctx.strokeRect( m.x * width, m.y * height, m.w * width, m.h * height );
	}
	ctx.restore();
}

/**
 * Create a Abdelhamed Product Ad Studio rendering engine instance.
 *
 * @param {Object}   config             Engine configuration.
 * @param {Array}    config.fonts       Font manifest entries [{family, weight, url, unicodeRange}].
 * @param {Object}   config.elements    Map of element name => SVG markup string.
 * @param {Function} config.imageLoader Optional async loader(sourceOrId) => Image|Canvas.
 * @return {Object} Engine instance with ready(), render(), export(), release().
 */
export function createEngine( {
	fonts = [],
	elements = {},
	imageLoader = defaultImageLoader,
} = {} ) {
	let readyPromise = null;
	const analysisCache = new WeakMap();
	const svgCache = new Map();

	/**
	 * Load all bundled local fonts via CSS Font Loading API.
	 *
	 * @return {Promise<void>} Resolves once bundled fonts finish loading.
	 */
	function ready() {
		if ( readyPromise ) {
			return readyPromise;
		}

		readyPromise = ( async () => {
			if (
				typeof document === 'undefined' ||
				typeof FontFace === 'undefined' ||
				! document.fonts
			) {
				return;
			}

			const loads = fonts.map( async ( font ) => {
				try {
					const descriptors = {
						weight: String( font.weight || '400' ),
						style: 'normal',
					};
					if ( font.unicodeRange ) {
						descriptors.unicodeRange = font.unicodeRange;
					}
					const face = new FontFace(
						font.family,
						`url(${ font.url }) format('woff2')`,
						descriptors
					);
					const loaded = await face.load();
					document.fonts.add( loaded );
				} catch ( _err ) {
					// Graceful fallback to system font if an individual woff2 fails.
				}
			} );

			await Promise.all( loads );
		} )();

		return readyPromise;
	}

	async function getSvgImage( name, color ) {
		const raw = elements[ name ];
		if ( ! raw ) {
			return null;
		}
		const cacheKey = `${ name }::${ color }`;
		if ( svgCache.has( cacheKey ) ) {
			return svgCache.get( cacheKey );
		}
		const img = await loadColoredSvg( raw, color );
		if ( img ) {
			svgCache.set( cacheKey, img );
		}
		return img;
	}

	function getAnalysis( img ) {
		if ( ! img || typeof img !== 'object' ) {
			return null;
		}
		if ( analysisCache.has( img ) ) {
			return analysisCache.get( img );
		}
		const result = analyzeImage( img );
		analysisCache.set( img, result );
		return result;
	}

	/**
	 * Render a single creative onto a fresh Canvas2D surface.
	 *
	 * @param {Object} params Render parameters.
	 * @return {Promise<{canvas: HTMLCanvasElement, layout: Object, warnings: Array, width: number, height: number}>} Result.
	 */
	async function render( params ) {
		const {
			template,
			style = {},
			ratio = '1:1',
			product = {},
			brandKit = DEFAULT_BRAND_KIT,
			overrides = {},
			scale = 1,
			promo = {},
			copy = {},
			isRtl = false,
			showSafeZones = false,
			canvas: externalCanvas = null,
		} = params || {};
		await ready();

		const ratioSpec = RATIOS[ ratio ] || RATIOS[ '1:1' ];
		const width = Math.max( 1, Math.round( ratioSpec.width * scale ) );
		const height = Math.max( 1, Math.round( ratioSpec.height * scale ) );
		const shortSide = Math.min( width, height );

		const canvas = externalCanvas || document.createElement( 'canvas' );
		canvas.width = width;
		canvas.height = height;
		const ctx = canvas.getContext( '2d' );

		const mergedBrandKit = {
			...DEFAULT_BRAND_KIT,
			...brandKit,
			colors: {
				...DEFAULT_BRAND_KIT.colors,
				...( brandKit && brandKit.colors ? brandKit.colors : {} ),
			},
			fonts: {
				...DEFAULT_BRAND_KIT.fonts,
				...( brandKit && brandKit.fonts ? brandKit.fonts : {} ),
			},
			cta: {
				...DEFAULT_BRAND_KIT.cta,
				...( brandKit && brandKit.cta ? brandKit.cta : {} ),
			},
			badges: {
				...DEFAULT_BRAND_KIT.badges,
				...( brandKit && brandKit.badges ? brandKit.badges : {} ),
			},
		};

		const enrichedProduct = enrichProduct( product, mergedBrandKit );
		const mainImgSource =
			enrichedProduct.image_url || enrichedProduct.image;
		const mainImage = mainImgSource
			? await imageLoader( mainImgSource )
			: null;
		const mainAnalysis = mainImage ? getAnalysis( mainImage ) : null;

		const tokens = buildColorTokens( mergedBrandKit, style, mainAnalysis );
		const ctaLang = isRtl ? 'ar' : 'en';

		const context = {
			product: enrichedProduct,
			brand: {
				logo: mergedBrandKit.logo_url || mergedBrandKit.logo_id,
				logo_dark:
					mergedBrandKit.logo_dark_url || mergedBrandKit.logo_dark_id,
				cta:
					mergedBrandKit.cta[ ctaLang ] ||
					mergedBrandKit.cta.en ||
					'Shop now',
				name: mergedBrandKit.site_name || '',
				badges: mergedBrandKit.badges,
			},
			promo: promo || {},
			copy: copy || {},
		};

		const bgHex = drawBackground(
			ctx,
			template.background,
			style,
			tokens,
			width,
			height
		);

		const layout = {};
		const warnings = [];
		const styleRadius =
			typeof style.cornerRadius === 'number' ? style.cornerRadius : 0.025;
		const shadowMult =
			typeof style.shadowStrength === 'number' ? style.shadowStrength : 1;

		const renderLayer = async ( rawLayer ) => {
			const layer = mergeLayer(
				rawLayer,
				ratio,
				overrides ? overrides[ rawLayer.id ] : null
			);

			if ( layer.hidden === true ) {
				return;
			}
			if ( ! evaluateVisibleIf( layer.visibleIf, context ) ) {
				return;
			}

			const box = computeFrameBox(
				layer.frame,
				width,
				height,
				isRtl,
				layer.mirror
			);

			layout[ layer.id ] = {
				id: layer.id,
				type: layer.type,
				box,
				frame: layer.frame,
			};

			if ( layer.type === 'gradient' ) {
				ctx.save();
				const angle = ( ( layer.angle || 180 ) * Math.PI ) / 180;
				const dx = ( Math.cos( angle ) * box.w ) / 2;
				const dy = ( Math.sin( angle ) * box.h ) / 2;
				const grad = ctx.createLinearGradient(
					box.cx - dx,
					box.cy - dy,
					box.cx + dx,
					box.cy + dy
				);
				const fromColor = resolveColorToken(
					layer.from,
					tokens,
					'rgba(0,0,0,0)'
				);
				const toColor = resolveColorToken(
					layer.to,
					tokens,
					'rgba(0,0,0,0.65)'
				);
				grad.addColorStop( 0, fromColor );
				grad.addColorStop( 1, toColor );
				ctx.fillStyle = grad;
				const rad = ( layer.radius || 0 ) * shortSide;
				if ( rad > 0 ) {
					traceRoundedRect( ctx, box.x, box.y, box.w, box.h, rad );
					ctx.fill();
				} else {
					ctx.fillRect( box.x, box.y, box.w, box.h );
				}
				ctx.restore();
				return;
			}

			if ( layer.type === 'shape' ) {
				ctx.save();
				if ( typeof layer.opacity === 'number' ) {
					ctx.globalAlpha = layer.opacity;
				}
				const fill = layer.fill
					? resolveColorToken( layer.fill, tokens, tokens.primary )
					: null;
				const stroke = layer.stroke
					? resolveColorToken( layer.stroke, tokens, tokens.primary )
					: null;

				if ( layer.element ) {
					const svgImg = await getSvgImage(
						layer.element,
						fill || tokens.primary
					);
					if ( svgImg ) {
						ctx.drawImage( svgImg, box.x, box.y, box.w, box.h );
					}
					ctx.restore();
					return;
				}

				const shapeKind = layer.shape || 'rounded';
				if ( shapeKind === 'ellipse' ) {
					ctx.beginPath();
					ctx.ellipse(
						box.cx,
						box.cy,
						box.w / 2,
						box.h / 2,
						0,
						0,
						Math.PI * 2
					);
				} else {
					const rad =
						shapeKind === 'rect'
							? 0
							: ( layer.radius !== undefined
									? layer.radius
									: styleRadius ) * shortSide;
					traceRoundedRect( ctx, box.x, box.y, box.w, box.h, rad );
				}

				if ( fill ) {
					ctx.fillStyle = fill;
					ctx.fill();
				}
				if ( stroke ) {
					ctx.strokeStyle = stroke;
					ctx.lineWidth = Math.max(
						1,
						( layer.strokeWidth || 0.004 ) * shortSide
					);
					ctx.stroke();
				}
				ctx.restore();
				return;
			}

			if ( layer.type === 'image' ) {
				let source = layer.src;
				if ( ! source && layer.bind ) {
					source = resolvePath( context, layer.bind );
					if ( layer.bind === 'product.image' && mainImage ) {
						source = mainImage;
					} else if (
						layer.bind === 'brand.logo' &&
						bgHex &&
						contrastRatio( '#FFFFFF', bgHex ) >
							contrastRatio( '#111111', bgHex ) &&
						context.brand.logo_dark
					) {
						source = context.brand.logo_dark;
					}
				}

				const loadedImg =
					source === mainImage
						? mainImage
						: await imageLoader( source );
				if ( ! loadedImg ) {
					return;
				}

				const analysis =
					loadedImg === mainImage
						? mainAnalysis
						: getAnalysis( loadedImg );

				const shadow = layer.shadow
					? {
							...layer.shadow,
							opacity:
								( layer.shadow.opacity || 0.2 ) * shadowMult,
					  }
					: null;

				drawFittedImage( ctx, loadedImg, box, analysis, {
					fit: layer.fit || 'contain-trimmed',
					shadow,
					removeWhiteBg: Boolean( layer.removeWhiteBg ),
					autoFrame:
						layer.autoFrame !== false &&
						layer.bind !== 'brand.logo',
					radius: layer.radius || 0,
					shortSide,
				} );
				return;
			}

			if ( layer.type === 'badge' ) {
				const elementName =
					( style && style.badgeElement ) || layer.element || 'pill';
				const fill = resolveColorToken(
					layer.fill,
					tokens,
					tokens.accent
				);
				const textColor = resolveColorToken(
					layer.textColor,
					tokens,
					tokens.text_on_accent
				);
				const svgImg = await getSvgImage( elementName, fill );

				ctx.save();
				if ( svgImg ) {
					ctx.drawImage( svgImg, box.x, box.y, box.w, box.h );
				} else {
					ctx.fillStyle = fill;
					traceRoundedRect(
						ctx,
						box.x,
						box.y,
						box.w,
						box.h,
						Math.min( box.w, box.h ) / 2
					);
					ctx.fill();
				}
				ctx.restore();

				const badgeText = interpolateText(
					layer.text || '',
					context,
					mergedBrandKit.numerals
				);
				if ( badgeText.trim() ) {
					const dir =
						layer.direction && layer.direction !== 'auto'
							? layer.direction
							: detectTextDirection( badgeText );
					const fontSpec = resolveFontSpec(
						layer.font || 'display',
						dir,
						mergedBrandKit,
						style
					);
					const inset = elementName === 'starburst' ? 0.19 : 0.11;
					const textBox = {
						x: box.x + box.w * inset,
						y: box.y + box.h * inset,
						w: box.w * ( 1 - inset * 2 ),
						h: box.h * ( 1 - inset * 2 ),
						cx: box.cx,
						cy: box.cy,
					};
					drawTextInBox( ctx, {
						text: badgeText,
						box: textBox,
						family: fontSpec.family,
						weight: fontSpec.weight,
						maxSizePx: ( layer.size || 0.055 ) * shortSide,
						minSizePx: ( layer.minSize || 0.024 ) * shortSide,
						maxLines: layer.maxLines || 2,
						align: 'center',
						direction: dir,
						color: textColor,
					} );
				}
				return;
			}

			if ( layer.type === 'text' ) {
				const resolvedText = interpolateText(
					layer.text || '',
					context,
					mergedBrandKit.numerals
				);
				if ( ! resolvedText.trim() ) {
					return;
				}

				const dir =
					layer.direction && layer.direction !== 'auto'
						? layer.direction
						: detectTextDirection( resolvedText );
				const fontSpec = resolveFontSpec(
					layer.font || 'body',
					dir,
					mergedBrandKit,
					style
				);
				const color = resolveColorToken(
					layer.color,
					tokens,
					tokens.text
				);
				const align = resolveTextAlign(
					layer.align || 'center',
					isRtl,
					layer.mirror
				);

				// Optional pill background behind text layer.
				let textBox = box;
				if ( layer.background ) {
					const pillBg = resolveColorToken(
						layer.background,
						tokens,
						tokens.primary
					);
					ctx.save();
					ctx.fillStyle = pillBg;
					const r =
						( layer.radius !== undefined
							? layer.radius
							: styleRadius ) * shortSide;
					traceRoundedRect( ctx, box.x, box.y, box.w, box.h, r );
					ctx.fill();
					ctx.restore();

					const padX = box.w * 0.08;
					const padY = box.h * 0.14;
					textBox = {
						x: box.x + padX,
						y: box.y + padY,
						w: Math.max( 10, box.w - padX * 2 ),
						h: Math.max( 10, box.h - padY * 2 ),
						cx: box.cx,
						cy: box.cy,
					};
				}

				const metrics = drawTextInBox( ctx, {
					text: resolvedText,
					box: textBox,
					family: fontSpec.family,
					weight: fontSpec.weight,
					maxSizePx: ( layer.size || 0.055 ) * shortSide,
					minSizePx: ( layer.minSize || 0.024 ) * shortSide,
					maxLines: layer.maxLines || 2,
					lineHeightRatio: layer.lineHeight || 1.22,
					align,
					valign: layer.valign || 'middle',
					direction: dir,
					color,
					strikethrough: Boolean( layer.strikethrough ),
					textShadow: layer.textShadow || null,
					uppercase: Boolean( layer.uppercase ),
				} );

				if ( metrics.overflowed ) {
					warnings.push( {
						layerId: layer.id,
						code: 'text_truncated',
						message: `Layer "${ layer.id }" truncated with ellipsis at minimum font size.`,
					} );
				}

				// Record contrast warning against resolved surface/background.
				const compareBg = layer.background
					? resolveColorToken( layer.background, tokens, bgHex )
					: bgHex;
				const ratioValue = contrastRatio( color, compareBg );
				const minContrast = layer.font === 'display' ? 3.0 : 4.5;
				if ( ratioValue < minContrast ) {
					warnings.push( {
						layerId: layer.id,
						code: 'low_contrast',
						contrast: Number( ratioValue.toFixed( 2 ) ),
						message: `Layer "${
							layer.id
						}" contrast ${ ratioValue.toFixed(
							2
						) } is below ${ minContrast }.`,
					} );
				}
				return;
			}

			if ( layer.type === 'group' ) {
				// Dynamic trust-badges strip (renders active store trust badges with own generic icons).
				if ( layer.groupKind === 'trust-badges' ) {
					const activeBadges = [
						{ key: 'cod', icon: 'cod', label: context.copy.cod },
						{
							key: 'free_shipping',
							icon: 'truck',
							label: context.copy.free_shipping,
						},
						{
							key: 'returns',
							icon: 'returns',
							label: context.copy.returns,
						},
						{
							key: 'warranty',
							icon: 'shield',
							label: context.copy.warranty,
						},
					].filter(
						( b ) =>
							mergedBrandKit.badges &&
							mergedBrandKit.badges[ b.key ] &&
							b.label
					);

					if ( activeBadges.length === 0 ) {
						return;
					}

					const gap = box.w * 0.025;
					const itemW =
						( box.w - gap * ( activeBadges.length - 1 ) ) /
						activeBadges.length;
					const pillBg = resolveColorToken(
						layer.fill,
						tokens,
						hexToRgba( tokens.primary, 0.1 )
					);
					const fg = resolveColorToken(
						layer.textColor,
						tokens,
						tokens.text
					);
					const iconColor = resolveColorToken(
						layer.iconColor,
						tokens,
						tokens.primary
					);

					for ( let i = 0; i < activeBadges.length; i++ ) {
						const item = activeBadges[ i ];
						const idx = isRtl ? activeBadges.length - 1 - i : i;
						const ix = box.x + idx * ( itemW + gap );
						ctx.save();
						ctx.fillStyle = pillBg;
						traceRoundedRect(
							ctx,
							ix,
							box.y,
							itemW,
							box.h,
							Math.min( box.h * 0.3, 18 )
						);
						ctx.fill();
						ctx.restore();

						const iconSize = Math.min( box.h * 0.44, itemW * 0.35 );
						const iconImg = await getSvgImage(
							item.icon,
							iconColor
						);
						if ( iconImg ) {
							ctx.drawImage(
								iconImg,
								ix + itemW / 2 - iconSize / 2,
								box.y + box.h * 0.12,
								iconSize,
								iconSize
							);
						}

						const dir = detectTextDirection( item.label );
						const fontSpec = resolveFontSpec(
							'body',
							dir,
							mergedBrandKit,
							style
						);
						drawTextInBox( ctx, {
							text: item.label,
							box: {
								x: ix + 6,
								y: box.y + box.h * 0.56,
								w: Math.max( 12, itemW - 12 ),
								h: box.h * 0.38,
								cx: ix + itemW / 2,
								cy: box.y + box.h * 0.75,
							},
							family: fontSpec.family,
							weight: fontSpec.weight,
							maxSizePx: Math.max( 12, shortSide * 0.025 ),
							minSizePx: 11,
							maxLines: 2,
							align: 'center',
							direction: dir,
							color: fg,
						} );
					}
					return;
				}

				// Dynamic color/variant swatches strip from product.variants.
				if ( layer.groupKind === 'variant-swatches' ) {
					const variants = ( enrichedProduct.variants || [] ).slice(
						0,
						6
					);
					if ( variants.length < 2 ) {
						return;
					}
					const diameter = Math.min(
						box.h,
						( box.w - ( variants.length - 1 ) * 12 ) /
							variants.length
					);
					const totalW =
						variants.length * diameter +
						( variants.length - 1 ) * 12;
					const startX = box.cx - totalW / 2;

					for ( let i = 0; i < variants.length; i++ ) {
						const v = variants[ i ];
						const vImg = await imageLoader(
							v.image_url || v.image
						);
						const cx =
							startX + i * ( diameter + 12 ) + diameter / 2;
						const cy = box.cy;
						ctx.save();
						ctx.beginPath();
						ctx.arc( cx, cy, diameter / 2, 0, Math.PI * 2 );
						ctx.fillStyle = tokens.surface;
						ctx.fill();
						ctx.clip();
						if ( vImg ) {
							ctx.drawImage(
								vImg,
								cx - diameter / 2,
								cy - diameter / 2,
								diameter,
								diameter
							);
						}
						ctx.restore();
						ctx.save();
						ctx.beginPath();
						ctx.arc( cx, cy, diameter / 2, 0, Math.PI * 2 );
						ctx.strokeStyle = tokens.primary;
						ctx.lineWidth = Math.max( 2, shortSide * 0.003 );
						ctx.stroke();
						ctx.restore();
					}
					return;
				}

				// Star rating row (1..5 stars).
				if ( layer.groupKind === 'rating-stars' ) {
					const rating = Number( enrichedProduct.rating || 0 );
					if ( rating <= 0 ) {
						return;
					}
					const starCount = 5;
					const starSize = Math.min( box.h, box.w / 6 );
					const gap = starSize * 0.2;
					const totalW =
						starCount * starSize + ( starCount - 1 ) * gap;
					const startX = box.cx - totalW / 2;
					const activeColor = resolveColorToken(
						layer.fill,
						tokens,
						tokens.accent
					);
					const mutedColor = hexToRgba( tokens.text, 0.18 );
					const activeStar = await getSvgImage( 'star', activeColor );
					const mutedStar = await getSvgImage( 'star', mutedColor );

					for ( let i = 0; i < starCount; i++ ) {
						const starImg =
							i + 1 <= Math.round( rating )
								? activeStar
								: mutedStar;
						if ( starImg ) {
							ctx.drawImage(
								starImg,
								startX + i * ( starSize + gap ),
								box.cy - starSize / 2,
								starSize,
								starSize
							);
						}
					}
					return;
				}

				// Generic child group container.
				if ( Array.isArray( layer.children ) ) {
					for ( const child of layer.children ) {
						await renderLayer( child );
					}
				}
			}
		};

		for ( const layer of template.layers || [] ) {
			await renderLayer( layer );
		}

		if ( showSafeZones ) {
			drawSafeZoneOverlay( ctx, template, ratio, width, height );
		}

		return {
			canvas,
			layout,
			warnings,
			width,
			height,
			tokens,
		};
	}

	/**
	 * Export a rendered result to a JPEG or PNG Blob.
	 *
	 * @param {Object} renderResult Output from render().
	 * @param {Object} options      {format: 'image/jpeg'|'image/png', quality: 0.9, release: false}.
	 * @return {Promise<Blob>} Encoded image Blob.
	 */
	function exportResult( renderResult, options = {} ) {
		const {
			format = 'image/jpeg',
			quality = 0.9,
			release = false,
		} = options;
		return new Promise( ( resolve, reject ) => {
			const canvas = renderResult && renderResult.canvas;
			if ( ! canvas || typeof canvas.toBlob !== 'function' ) {
				reject( new Error( 'Canvas export is unavailable.' ) );
				return;
			}

			canvas.toBlob(
				( blob ) => {
					if ( release ) {
						releaseCanvas( canvas );
					}
					if ( ! blob ) {
						reject( new Error( 'Failed to encode image blob.' ) );
						return;
					}
					resolve( blob );
				},
				format,
				quality
			);
		} );
	}

	return {
		ready,
		render,
		export: exportResult,
		release: releaseCanvas,
	};
}

export { releaseCanvas };
