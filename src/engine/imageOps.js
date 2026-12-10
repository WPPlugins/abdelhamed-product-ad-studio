/**
 * Local Canvas2D image analysis & manipulation:
 * - Downscaled bounding-box trim (alpha or corner-color distance)
 * - Optional edge flood-fill white background removal with feathered edges
 * - Dominant color extraction (quantized k-means / median bucket on 64x64)
 * - Auto photo framing for non-cutout lifestyle photos
 * - Soft blurred contact/drop shadow under trimmed products
 */

import { lightenColor, pickContrastText, rgbToHex } from './color';

const ANALYSIS_MAX_DIM = 256;
const COLOR_SAMPLE_DIM = 64;

/**
 * Create a lightweight offscreen canvas (standard DOM canvas for broad browser support).
 *
 * @param {number} width  Pixel width.
 * @param {number} height Pixel height.
 * @return {HTMLCanvasElement|null} Canvas element or null in non-DOM environments.
 */
function createTempCanvas( width, height ) {
	if ( typeof document === 'undefined' ) {
		return null;
	}
	const canvas = document.createElement( 'canvas' );
	canvas.width = Math.max( 1, Math.round( width ) );
	canvas.height = Math.max( 1, Math.round( height ) );
	return canvas;
}

/**
 * Release canvas GPU memory (critical for Safari/iOS bulk runs).
 *
 * @param {HTMLCanvasElement|null} canvas Canvas to release.
 */
export function releaseCanvas( canvas ) {
	if ( canvas ) {
		canvas.width = 0;
		canvas.height = 0;
	}
}

/**
 * Euclidean RGB color distance.
 *
 * @param {number} r1 Red 1.
 * @param {number} g1 Green 1.
 * @param {number} b1 Blue 1.
 * @param {number} r2 Red 2.
 * @param {number} g2 Green 2.
 * @param {number} b2 Blue 2.
 * @return {number} Distance in [0, 441.67].
 */
function colorDistance( r1, g1, b1, r2, g2, b2 ) {
	const dr = r1 - r2;
	const dg = g1 - g2;
	const db = b1 - b2;
	return Math.sqrt( dr * dr + dg * dg + db * db );
}

/**
 * Check if an RGB pixel is near-white.
 *
 * @param {number} r Red.
 * @param {number} g Green.
 * @param {number} b Blue.
 * @return {boolean} True when near-white.
 */
function isNearWhite( r, g, b ) {
	return r >= 235 && g >= 235 && b >= 235;
}

/**
 * Check if an RGB pixel is near-black.
 *
 * @param {number} r Red.
 * @param {number} g Green.
 * @param {number} b Blue.
 * @return {boolean} True when near-black.
 */
function isNearBlack( r, g, b ) {
	return r <= 22 && g <= 22 && b <= 22;
}

/**
 * Extract dominant accent color from RGBA pixel buffer (64x64).
 * Ignores transparent, near-white, near-black, and low-saturation neutral grays
 * unless no chromatic pixels exist.
 *
 * @param {Uint8ClampedArray} data RGBA pixel array.
 * @return {{dominant: string, dominantSoft: string, contrastText: string}} Color tokens.
 */
export function extractDominantColorFromPixels( data ) {
	const buckets = new Map();
	const fallbackBuckets = new Map();

	for ( let i = 0; i < data.length; i += 4 ) {
		const a = data[ i + 3 ];
		if ( a < 128 ) {
			continue;
		}
		const r = data[ i ];
		const g = data[ i + 1 ];
		const b = data[ i + 2 ];
		if ( isNearWhite( r, g, b ) || isNearBlack( r, g, b ) ) {
			continue;
		}

		// Quantize into 5-bit buckets (0..31 per channel).
		const qr = Math.floor( r / 8 );
		const qg = Math.floor( g / 8 );
		const qb = Math.floor( b / 8 );
		const key = qr * 1024 + qg * 32 + qb;

		const max = Math.max( r, g, b );
		const min = Math.min( r, g, b );
		const saturation = max === 0 ? 0 : ( max - min ) / max;

		const targetMap = saturation >= 0.16 ? buckets : fallbackBuckets;
		const entry = targetMap.get( key ) || {
			count: 0,
			rSum: 0,
			gSum: 0,
			bSum: 0,
			weight: 0,
		};
		const pixelWeight = 1 + saturation * 2;
		entry.count += 1;
		entry.weight += pixelWeight;
		entry.rSum += r * pixelWeight;
		entry.gSum += g * pixelWeight;
		entry.bSum += b * pixelWeight;
		targetMap.set( key, entry );
	}

	const pool = buckets.size > 0 ? buckets : fallbackBuckets;
	let best = null;
	for ( const bucket of pool.values() ) {
		if ( ! best || bucket.weight > best.weight ) {
			best = bucket;
		}
	}

	if ( ! best || best.weight === 0 ) {
		return {
			dominant: '#3B5BDB',
			dominantSoft: '#EDF2FF',
			contrastText: '#FFFFFF',
		};
	}

	const dominant = rgbToHex(
		best.rSum / best.weight,
		best.gSum / best.weight,
		best.bSum / best.weight
	);
	const dominantSoft = lightenColor( dominant, 0.85 );
	const contrastText = pickContrastText( dominant );

	return { dominant, dominantSoft, contrastText };
}

/**
 * Analyze a loaded image once: compute trimmed bounding box, corner white status,
 * photo-background detection, and dominant colors.
 *
 * @param {HTMLImageElement|HTMLCanvasElement} img Source image.
 * @return {Object} Image analysis metadata.
 */
export function analyzeImage( img ) {
	const naturalW = img.naturalWidth || img.width || 1;
	const naturalH = img.naturalHeight || img.height || 1;
	const defaultResult = {
		naturalW,
		naturalH,
		trimBox: { x: 0, y: 0, w: naturalW, h: naturalH },
		hasTransparency: false,
		hasWhiteCorners: false,
		isPhotoBackground: false,
		dominant: '#3B5BDB',
		dominantSoft: '#EDF2FF',
		contrastText: '#FFFFFF',
	};

	const scale = Math.min(
		1,
		ANALYSIS_MAX_DIM / Math.max( naturalW, naturalH )
	);
	const sampleW = Math.max( 1, Math.round( naturalW * scale ) );
	const sampleH = Math.max( 1, Math.round( naturalH * scale ) );
	const workCanvas = createTempCanvas( sampleW, sampleH );
	if ( ! workCanvas ) {
		return defaultResult;
	}

	try {
		const ctx = workCanvas.getContext( '2d', { willReadFrequently: true } );
		ctx.drawImage( img, 0, 0, sampleW, sampleH );
		const imageData = ctx.getImageData( 0, 0, sampleW, sampleH );
		const data = imageData.data;

		const getPixel = ( x, y ) => {
			const idx = ( y * sampleW + x ) * 4;
			return [
				data[ idx ],
				data[ idx + 1 ],
				data[ idx + 2 ],
				data[ idx + 3 ],
			];
		};

		const corners = [
			getPixel( 0, 0 ),
			getPixel( sampleW - 1, 0 ),
			getPixel( 0, sampleH - 1 ),
			getPixel( sampleW - 1, sampleH - 1 ),
		];

		const transparentCorners = corners.filter(
			( c ) => c[ 3 ] <= 10
		).length;
		const hasTransparency = transparentCorners >= 2;
		const whiteCorners = corners.filter(
			( c ) => c[ 3 ] > 200 && isNearWhite( c[ 0 ], c[ 1 ], c[ 2 ] )
		).length;
		const hasWhiteCorners = ! hasTransparency && whiteCorners >= 3;

		// Corner color consistency check for solid studio background vs busy lifestyle photo.
		const ref = corners[ 0 ];
		const cornersMatch =
			! hasTransparency &&
			corners.every(
				( c ) =>
					colorDistance(
						c[ 0 ],
						c[ 1 ],
						c[ 2 ],
						ref[ 0 ],
						ref[ 1 ],
						ref[ 2 ]
					) < 28
			);
		const isPhotoBackground = ! hasTransparency && ! cornersMatch;

		let minX = sampleW;
		let minY = sampleH;
		let maxX = -1;
		let maxY = -1;

		if ( hasTransparency || cornersMatch ) {
			const threshold = 26;
			for ( let y = 0; y < sampleH; y++ ) {
				for ( let x = 0; x < sampleW; x++ ) {
					const idx = ( y * sampleW + x ) * 4;
					const a = data[ idx + 3 ];
					const isForeground = hasTransparency
						? a > 10
						: a > 10 &&
						  colorDistance(
								data[ idx ],
								data[ idx + 1 ],
								data[ idx + 2 ],
								ref[ 0 ],
								ref[ 1 ],
								ref[ 2 ]
						  ) > threshold;

					if ( isForeground ) {
						if ( x < minX ) {
							minX = x;
						}
						if ( y < minY ) {
							minY = y;
						}
						if ( x > maxX ) {
							maxX = x;
						}
						if ( y > maxY ) {
							maxY = y;
						}
					}
				}
			}
		}

		let trimBox = { x: 0, y: 0, w: naturalW, h: naturalH };
		if ( maxX > minX && maxY > minY ) {
			const pad = 1;
			const tx = Math.max( 0, Math.floor( ( minX - pad ) / scale ) );
			const ty = Math.max( 0, Math.floor( ( minY - pad ) / scale ) );
			const tr = Math.min(
				naturalW,
				Math.ceil( ( maxX + 1 + pad ) / scale )
			);
			const tb = Math.min(
				naturalH,
				Math.ceil( ( maxY + 1 + pad ) / scale )
			);
			if ( tr - tx >= 8 && tb - ty >= 8 ) {
				trimBox = { x: tx, y: ty, w: tr - tx, h: tb - ty };
			}
		}

		// Downscale to 64x64 for dominant color sampling.
		const colorCanvas = createTempCanvas(
			COLOR_SAMPLE_DIM,
			COLOR_SAMPLE_DIM
		);
		let colorStats = {
			dominant: defaultResult.dominant,
			dominantSoft: defaultResult.dominantSoft,
			contrastText: defaultResult.contrastText,
		};
		if ( colorCanvas ) {
			const cCtx = colorCanvas.getContext( '2d', {
				willReadFrequently: true,
			} );
			cCtx.drawImage(
				img,
				trimBox.x,
				trimBox.y,
				trimBox.w,
				trimBox.h,
				0,
				0,
				COLOR_SAMPLE_DIM,
				COLOR_SAMPLE_DIM
			);
			const cData = cCtx.getImageData(
				0,
				0,
				COLOR_SAMPLE_DIM,
				COLOR_SAMPLE_DIM
			).data;
			colorStats = extractDominantColorFromPixels( cData );
			releaseCanvas( colorCanvas );
		}

		return {
			naturalW,
			naturalH,
			trimBox,
			hasTransparency,
			hasWhiteCorners,
			isPhotoBackground,
			...colorStats,
		};
	} catch ( _err ) {
		return defaultResult;
	} finally {
		releaseCanvas( workCanvas );
	}
}

/**
 * Remove near-white edge-connected background via BFS flood-fill with soft 2px feathering.
 *
 * @param {HTMLImageElement|HTMLCanvasElement} img       Source image.
 * @param {Object}                             trimBox   Crop bounds {x, y, w, h}.
 * @param {number}                             tolerance Distance tolerance (default 32).
 * @return {HTMLCanvasElement|null} Processed transparent canvas.
 */
export function removeWhiteBackground( img, trimBox, tolerance = 32 ) {
	const maxSide = 1080;
	const scale = Math.min( 1, maxSide / Math.max( trimBox.w, trimBox.h ) );
	const w = Math.max( 1, Math.round( trimBox.w * scale ) );
	const h = Math.max( 1, Math.round( trimBox.h * scale ) );
	const canvas = createTempCanvas( w, h );
	if ( ! canvas ) {
		return null;
	}

	const ctx = canvas.getContext( '2d', { willReadFrequently: true } );
	ctx.drawImage(
		img,
		trimBox.x,
		trimBox.y,
		trimBox.w,
		trimBox.h,
		0,
		0,
		w,
		h
	);

	const imageData = ctx.getImageData( 0, 0, w, h );
	const data = imageData.data;
	const visited = new Uint8Array( w * h );
	const bgMask = new Uint8Array( w * h );
	const queue = new Int32Array( w * h );
	let head = 0;
	let tail = 0;

	const isWhiteEnough = ( idx ) => {
		const p = idx * 4;
		return (
			colorDistance(
				data[ p ],
				data[ p + 1 ],
				data[ p + 2 ],
				255,
				255,
				255
			) <= tolerance
		);
	};

	const enqueue = ( x, y ) => {
		const idx = y * w + x;
		if ( ! visited[ idx ] && isWhiteEnough( idx ) ) {
			visited[ idx ] = 1;
			queue[ tail++ ] = idx;
		}
	};

	for ( let x = 0; x < w; x++ ) {
		enqueue( x, 0 );
		enqueue( x, h - 1 );
	}
	for ( let y = 0; y < h; y++ ) {
		enqueue( 0, y );
		enqueue( w - 1, y );
	}

	while ( head < tail ) {
		const idx = queue[ head++ ];
		bgMask[ idx ] = 1;
		data[ idx * 4 + 3 ] = 0;

		const x = idx % w;
		const y = ( idx - x ) / w;
		if ( x > 0 ) {
			enqueue( x - 1, y );
		}
		if ( x < w - 1 ) {
			enqueue( x + 1, y );
		}
		if ( y > 0 ) {
			enqueue( x, y - 1 );
		}
		if ( y < h - 1 ) {
			enqueue( x, y + 1 );
		}
	}

	// 1px soft edge feathering on boundary pixels touching the removed background.
	for ( let y = 1; y < h - 1; y++ ) {
		for ( let x = 1; x < w - 1; x++ ) {
			const idx = y * w + x;
			if ( bgMask[ idx ] ) {
				continue;
			}
			const touchesBg =
				bgMask[ idx - 1 ] ||
				bgMask[ idx + 1 ] ||
				bgMask[ idx - w ] ||
				bgMask[ idx + w ];
			if ( touchesBg ) {
				const p = idx * 4;
				const dist = colorDistance(
					data[ p ],
					data[ p + 1 ],
					data[ p + 2 ],
					255,
					255,
					255
				);
				if ( dist < tolerance * 1.8 ) {
					data[ p + 3 ] = Math.round( data[ p + 3 ] * 0.45 );
				}
			}
		}
	}

	ctx.putImageData( imageData, 0, 0 );
	return canvas;
}

/**
 * Draw a rounded rectangle path on a Canvas2D context.
 *
 * @param {CanvasRenderingContext2D} ctx    Canvas context.
 * @param {number}                   x      Left.
 * @param {number}                   y      Top.
 * @param {number}                   w      Width.
 * @param {number}                   h      Height.
 * @param {number}                   radius Corner radius in px.
 */
export function traceRoundedRect( ctx, x, y, w, h, radius ) {
	const r = Math.max( 0, Math.min( radius, Math.min( w, h ) / 2 ) );
	ctx.beginPath();
	ctx.moveTo( x + r, y );
	ctx.lineTo( x + w - r, y );
	ctx.quadraticCurveTo( x + w, y, x + w, y + r );
	ctx.lineTo( x + w, y + h - r );
	ctx.quadraticCurveTo( x + w, y + h, x + w - r, y + h );
	ctx.lineTo( x + r, y + h );
	ctx.quadraticCurveTo( x, y + h, x, y + h - r );
	ctx.lineTo( x, y + r );
	ctx.quadraticCurveTo( x, y, x + r, y );
	ctx.closePath();
}

/**
 * Draw a product/logo image inside a target box with trim, optional white-BG removal,
 * auto photo framing, and soft contact shadow.
 *
 * @param {CanvasRenderingContext2D} ctx      Canvas 2D context.
 * @param {HTMLImageElement}         img      Loaded image element.
 * @param {Object}                   box      Target box {x, y, w, h, cx, cy}.
 * @param {Object}                   analysis Output from analyzeImage().
 * @param {Object}                   options  Layer rendering options.
 */
export function drawFittedImage( ctx, img, box, analysis, options = {} ) {
	const {
		fit = 'contain-trimmed',
		shadow = null,
		removeWhiteBg = false,
		autoFrame = true,
		radius = 0,
		shortSide = 1080,
		borderColor = 'rgba(0,0,0,0.08)',
	} = options;

	const useTrim = fit === 'contain-trimmed' && analysis && analysis.trimBox;
	const srcBox = useTrim
		? analysis.trimBox
		: {
				x: 0,
				y: 0,
				w: img.naturalWidth || img.width || 1,
				h: img.naturalHeight || img.height || 1,
		  };

	let drawSource = img;
	let drawSx = srcBox.x;
	let drawSy = srcBox.y;
	let drawSw = srcBox.w;
	let drawSh = srcBox.h;
	let tempCanvas = null;

	if ( removeWhiteBg && analysis && analysis.hasWhiteCorners ) {
		tempCanvas = removeWhiteBackground( img, srcBox );
		if ( tempCanvas ) {
			drawSource = tempCanvas;
			drawSx = 0;
			drawSy = 0;
			drawSw = tempCanvas.width;
			drawSh = tempCanvas.height;
		}
	}

	const aspect = drawSw / Math.max( 1, drawSh );
	let destW = box.w;
	let destH = box.h;

	if ( fit === 'cover' ) {
		ctx.save();
		const rPx = radius > 0 ? radius * shortSide : 0;
		if ( rPx > 0 ) {
			traceRoundedRect( ctx, box.x, box.y, box.w, box.h, rPx );
			ctx.clip();
		} else {
			ctx.beginPath();
			ctx.rect( box.x, box.y, box.w, box.h );
			ctx.clip();
		}
		const boxAspect = box.w / Math.max( 1, box.h );
		let cw = drawSw;
		let ch = drawSh;
		let cx = drawSx;
		let cy = drawSy;
		if ( aspect > boxAspect ) {
			cw = drawSh * boxAspect;
			cx = drawSx + ( drawSw - cw ) / 2;
		} else {
			ch = drawSw / boxAspect;
			cy = drawSy + ( drawSh - ch ) / 2;
		}
		ctx.drawImage( drawSource, cx, cy, cw, ch, box.x, box.y, box.w, box.h );
		ctx.restore();
		releaseCanvas( tempCanvas );
		return;
	}

	if ( box.w / Math.max( 1, box.h ) > aspect ) {
		destH = box.h;
		destW = destH * aspect;
	} else {
		destW = box.w;
		destH = destW / Math.max( 0.01, aspect );
	}

	const destX = box.cx - destW / 2;
	const destY = box.cy - destH / 2;

	const shouldFramePhoto =
		autoFrame && ! tempCanvas && analysis && analysis.isPhotoBackground;
	let effectiveRadius = 0;
	if ( radius > 0 ) {
		effectiveRadius = radius * shortSide;
	} else if ( shouldFramePhoto ) {
		effectiveRadius = Math.round( shortSide * 0.026 );
	}

	// Contact shadow beneath cutout / framed product.
	if ( shadow && shadow.opacity > 0 ) {
		ctx.save();
		const blurPx = ( shadow.blur || 0.04 ) * shortSide;
		ctx.fillStyle = `rgba(15, 23, 42, ${ shadow.opacity })`;
		ctx.filter = `blur(${ Math.max( 2, Math.round( blurPx ) ) }px)`;
		ctx.beginPath();
		ctx.ellipse(
			box.cx,
			destY + destH - Math.max( 4, destH * 0.02 ),
			destW * 0.4,
			Math.max( 8, destH * 0.045 ),
			0,
			0,
			Math.PI * 2
		);
		ctx.fill();
		ctx.restore();
	}

	ctx.save();
	if ( effectiveRadius > 0 ) {
		traceRoundedRect( ctx, destX, destY, destW, destH, effectiveRadius );
		ctx.clip();
	}

	ctx.drawImage(
		drawSource,
		drawSx,
		drawSy,
		drawSw,
		drawSh,
		destX,
		destY,
		destW,
		destH
	);
	ctx.restore();

	if ( shouldFramePhoto && effectiveRadius > 0 ) {
		ctx.save();
		traceRoundedRect( ctx, destX, destY, destW, destH, effectiveRadius );
		ctx.strokeStyle = borderColor;
		ctx.lineWidth = Math.max( 1.5, shortSide * 0.003 );
		ctx.stroke();
		ctx.restore();
	}

	releaseCanvas( tempCanvas );
}
