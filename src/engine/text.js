/**
 * Canvas2D word wrapping, ellipsis truncation, and binary-search auto-fit text engine.
 */

import { detectTextDirection, isolateMixedBiDi } from './tokens';

/**
 * Build a valid CSS font string for CanvasRenderingContext2D.
 *
 * @param {string} weight Font weight (e.g. '700').
 * @param {number} sizePx Font size in pixels.
 * @param {string} family Primary font family name.
 * @return {string} CSS font descriptor.
 */
export function buildCanvasFont( weight, sizePx, family ) {
	const fallback =
		family === 'Playfair Display'
			? 'Georgia, serif'
			: 'system-ui, -apple-system, "Segoe UI", sans-serif';
	return `${ weight } ${ sizePx }px "${ family }", ${ fallback }`;
}

/**
 * Truncate a single line with an ellipsis so it fits inside maxWidth.
 *
 * @param {CanvasRenderingContext2D} ctx      Canvas 2D context.
 * @param {string}                   line     Text line.
 * @param {number}                   maxWidth Max pixel width.
 * @return {string} Truncated line.
 */
function truncateWithEllipsis( ctx, line, maxWidth ) {
	const ellipsis = '…';
	if ( ctx.measureText( line ).width <= maxWidth ) {
		return line;
	}

	let low = 0;
	let high = line.length;
	while ( low < high ) {
		const mid = Math.ceil( ( low + high ) / 2 );
		const candidate = line.slice( 0, mid ).trimEnd() + ellipsis;
		if ( ctx.measureText( candidate ).width <= maxWidth ) {
			low = mid;
		} else {
			high = mid - 1;
		}
	}

	return line.slice( 0, low ).trimEnd() + ellipsis;
}

/**
 * Wrap text into lines that fit maxWidth, respecting explicit newlines.
 *
 * @param {CanvasRenderingContext2D} ctx      Canvas 2D context (font already set).
 * @param {string}                   text     Input string.
 * @param {number}                   maxWidth Maximum line width in pixels.
 * @return {string[]} Array of wrapped lines.
 */
export function wrapTextLines( ctx, text, maxWidth ) {
	if ( ! text || maxWidth <= 0 ) {
		return [];
	}

	const paragraphs = String( text ).split( /\r?\n/ );
	const lines = [];

	for ( const paragraph of paragraphs ) {
		const trimmed = paragraph.trim();
		if ( ! trimmed ) {
			lines.push( '' );
			continue;
		}

		const words = trimmed.split( /\s+/ );
		let currentLine = words[ 0 ];

		for ( let i = 1; i < words.length; i++ ) {
			const candidate = `${ currentLine } ${ words[ i ] }`;
			if ( ctx.measureText( candidate ).width <= maxWidth ) {
				currentLine = candidate;
			} else {
				lines.push( currentLine );
				currentLine = words[ i ];
			}
		}

		lines.push( currentLine );
	}

	return lines;
}

/**
 * Compute optimal font size (binary search between minSizePx and maxSizePx)
 * and final wrapped lines that fit inside box {w, h} and maxLines.
 *
 * @param {CanvasRenderingContext2D} ctx     Canvas 2D context.
 * @param {Object}                   options Fitting options.
 * @return {{fontSize: number, lines: string[], lineHeight: number, totalHeight: number, overflowed: boolean, maxLineWidth: number}} Layout result.
 */
export function fitTextToBox( ctx, options ) {
	const {
		text,
		family,
		weight,
		maxSizePx,
		minSizePx,
		boxWidth,
		boxHeight,
		maxLines = 3,
		lineHeightRatio = 1.22,
	} = options;

	const safeMax = Math.max( 8, maxSizePx );

	const evaluate = ( sizePx ) => {
		ctx.font = buildCanvasFont( weight, sizePx, family );
		const lines = wrapTextLines( ctx, text, boxWidth );
		const lineHeight = sizePx * lineHeightRatio;
		const totalHeight = lines.length * lineHeight;
		let widest = 0;
		for ( const line of lines ) {
			const w = ctx.measureText( line ).width;
			if ( w > widest ) {
				widest = w;
			}
		}

		const fits =
			lines.length <= maxLines &&
			totalHeight <= boxHeight + 1 &&
			widest <= boxWidth + 1;

		return {
			fontSize: sizePx,
			lines,
			lineHeight,
			totalHeight,
			widest,
			fits,
		};
	};

	// Fast path: check maximum font size first.
	const maxCheck = evaluate( safeMax );
	if ( maxCheck.fits ) {
		return {
			fontSize: maxCheck.fontSize,
			lines: maxCheck.lines,
			lineHeight: maxCheck.lineHeight,
			totalHeight: maxCheck.totalHeight,
			maxLineWidth: maxCheck.widest,
			overflowed: false,
		};
	}

	// Binary search between safeMin and safeMax.
	const safeMin = Math.max(
		8,
		Math.min( minSizePx || safeMax * 0.5, safeMax )
	);
	let low = safeMin;
	let high = safeMax;
	let best = null;

	for ( let iter = 0; iter < 12; iter++ ) {
		const mid = ( low + high ) / 2;
		const probe = evaluate( mid );
		if ( probe.fits ) {
			best = probe;
			low = mid;
		} else {
			high = mid;
		}
	}

	if ( best ) {
		return {
			fontSize: Math.floor( best.fontSize ),
			lines: best.lines,
			lineHeight: best.lineHeight,
			totalHeight: best.totalHeight,
			maxLineWidth: best.widest,
			overflowed: false,
		};
	}

	// Fallback at minimum font size with ellipsis clamping to maxLines.
	ctx.font = buildCanvasFont( weight, safeMin, family );
	const minLineHeight = safeMin * lineHeightRatio;
	const maxAllowedByHeight = Math.max(
		1,
		Math.floor( boxHeight / minLineHeight )
	);
	const effectiveMaxLines = Math.min( maxLines, maxAllowedByHeight );
	const rawLines = wrapTextLines( ctx, text, boxWidth );
	let clampedLines = rawLines.slice( 0, effectiveMaxLines );
	let truncated = rawLines.length > effectiveMaxLines;

	if ( clampedLines.length > 0 ) {
		const lastIdx = clampedLines.length - 1;
		if ( truncated ) {
			clampedLines[ lastIdx ] = truncateWithEllipsis(
				ctx,
				clampedLines[ lastIdx ] + '…',
				boxWidth
			);
		} else if (
			ctx.measureText( clampedLines[ lastIdx ] ).width > boxWidth
		) {
			clampedLines[ lastIdx ] = truncateWithEllipsis(
				ctx,
				clampedLines[ lastIdx ],
				boxWidth
			);
			truncated = true;
		}
	}

	clampedLines = clampedLines.map( ( line ) =>
		ctx.measureText( line ).width > boxWidth
			? truncateWithEllipsis( ctx, line, boxWidth )
			: line
	);

	let maxLineWidth = 0;
	for ( const line of clampedLines ) {
		const w = ctx.measureText( line ).width;
		if ( w > maxLineWidth ) {
			maxLineWidth = w;
		}
	}

	return {
		fontSize: Math.floor( safeMin ),
		lines: clampedLines,
		lineHeight: minLineHeight,
		totalHeight: clampedLines.length * minLineHeight,
		maxLineWidth,
		overflowed: truncated,
	};
}

/**
 * Draw fitted multi-line text inside a pixel box with BiDi isolation,
 * alignment, optional pill background, text shadow, and strikethrough.
 *
 * @param {CanvasRenderingContext2D} ctx     Canvas 2D context.
 * @param {Object}                   options Draw options.
 * @return {Object} Fitted metrics.
 */
export function drawTextInBox( ctx, options ) {
	const {
		text,
		box,
		family,
		weight,
		maxSizePx,
		minSizePx,
		maxLines = 3,
		lineHeightRatio = 1.22,
		align = 'center',
		valign = 'middle',
		direction = 'auto',
		color = '#1B1B1B',
		strikethrough = false,
		textShadow = null,
		uppercase = false,
	} = options;

	if ( ! text || ! String( text ).trim() ) {
		return { lines: [], fontSize: 0, overflowed: false };
	}

	const dir = direction === 'auto' ? detectTextDirection( text ) : direction;
	const processed =
		uppercase && dir === 'ltr'
			? String( text ).toUpperCase()
			: String( text );
	const isolated = isolateMixedBiDi( processed, dir );

	const metrics = fitTextToBox( ctx, {
		text: isolated,
		family,
		weight,
		maxSizePx,
		minSizePx,
		boxWidth: box.w,
		boxHeight: box.h,
		maxLines,
		lineHeightRatio,
	} );

	ctx.save();
	ctx.font = buildCanvasFont( weight, metrics.fontSize, family );
	ctx.fillStyle = color;
	ctx.textBaseline = 'middle';
	if ( 'direction' in ctx ) {
		ctx.direction = dir;
	}

	if ( textShadow ) {
		ctx.shadowColor = textShadow.color || 'rgba(0,0,0,0.35)';
		ctx.shadowBlur = textShadow.blur || 8;
		ctx.shadowOffsetX = textShadow.offsetX || 0;
		ctx.shadowOffsetY = textShadow.offsetY || 2;
	}

	let anchorX = box.cx;
	if ( align === 'left' ) {
		anchorX = box.x;
		ctx.textAlign = 'left';
	} else if ( align === 'right' ) {
		anchorX = box.x + box.w;
		ctx.textAlign = 'right';
	} else {
		anchorX = box.cx;
		ctx.textAlign = 'center';
	}

	let startY = box.cy - metrics.totalHeight / 2 + metrics.lineHeight / 2;
	if ( valign === 'top' ) {
		startY = box.y + metrics.lineHeight / 2;
	} else if ( valign === 'bottom' ) {
		startY = box.y + box.h - metrics.totalHeight + metrics.lineHeight / 2;
	}

	metrics.lines.forEach( ( line, index ) => {
		const y = startY + index * metrics.lineHeight;
		ctx.fillText( line, anchorX, y );

		if ( strikethrough && line ) {
			const lineWidth = ctx.measureText( line ).width;
			let lineStartX = anchorX - lineWidth / 2;
			if ( align === 'left' ) {
				lineStartX = anchorX;
			} else if ( align === 'right' ) {
				lineStartX = anchorX - lineWidth;
			}
			ctx.save();
			ctx.strokeStyle = color;
			ctx.lineWidth = Math.max( 2, metrics.fontSize * 0.08 );
			ctx.beginPath();
			ctx.moveTo( lineStartX - 2, y );
			ctx.lineTo( lineStartX + lineWidth + 2, y );
			ctx.stroke();
			ctx.restore();
		}
	} );

	ctx.restore();
	return { ...metrics, direction: dir };
}
