import {
	Button,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import JSZip from 'jszip';
import { createEngine } from '../engine';
import { DEFAULT_BRAND_KIT, RATIOS } from '../engine/constants';
import { mergeLayer } from '../engine/layout';
import { meetsTemplateRequirements } from '../engine/tokens';
import {
	createAuthenticatedImageLoader,
	deleteCreative,
	deleteCustomTemplate,
	fetchBrandKit,
	fetchCreatives,
	fetchProduct,
	fetchProductsList,
	fetchTemplates,
	saveCustomTemplate,
	uploadCreative,
} from '../shared/api';
import { readScreenConfig } from '../shared/config';
import {
	buildAdCopyText,
	buildCopy,
	buildCreativeFilename,
} from '../shared/copy';
import { mountScreen } from '../shared/mountScreen';
import '../shared/admin.css';

const RATIO_LIST = [ '1:1', '4:5', '9:16', '1.91:1' ];
const COLOR_TOKEN_OPTIONS = [
	{ label: 'Primary', value: 'primary' },
	{ label: 'Secondary', value: 'secondary' },
	{ label: 'Accent', value: 'accent' },
	{ label: 'Surface', value: 'surface' },
	{ label: 'Text', value: 'text' },
	{ label: 'Text on Primary', value: 'text_on_primary' },
	{ label: 'Product Dominant', value: 'product.dominant' },
	{ label: 'Product Dominant Soft', value: 'product.dominantSoft' },
];
const BADGE_ELEMENT_OPTIONS = [
	{ label: 'Starburst', value: 'starburst' },
	{ label: 'Pill', value: 'pill' },
	{ label: 'Ribbon', value: 'ribbon' },
	{ label: 'Ticket', value: 'ticket' },
];

function TemplateThumb( {
	engine,
	template,
	style,
	ratio,
	product,
	brandKit,
	promo,
	copy,
	isRtl,
	selected,
	onSelect,
} ) {
	const canvasRef = useRef( null );
	const effectiveRatio = template.ratios.includes( ratio )
		? ratio
		: template.ratios[ 0 ];

	useEffect( () => {
		if ( ! engine || ! product || ! canvasRef.current ) {
			return;
		}
		engine
			.render( {
				template,
				style,
				ratio: effectiveRatio,
				product,
				brandKit,
				scale: 0.2,
				promo,
				copy,
				isRtl,
				canvas: canvasRef.current,
			} )
			.catch( () => {} );
	}, [
		engine,
		template,
		style,
		effectiveRatio,
		product,
		brandKit,
		promo,
		copy,
		isRtl,
	] );

	return (
		<button
			type="button"
			className={ `apas-template-card ${
				selected ? 'is-selected' : ''
			}` }
			onClick={ () => onSelect( template ) }
		>
			<canvas ref={ canvasRef } width="216" height="216" />
			<div className="apas-template-card__label">
				{ isRtl ? template.name.ar : template.name.en }
			</div>
		</button>
	);
}

function EditorApp() {
	const config = useMemo( () => readScreenConfig(), [] );
	const engine = useMemo(
		() =>
			createEngine( {
				fonts: config.fonts || [],
				elements: config.elements || {},
				imageLoader: createAuthenticatedImageLoader( config.nonce ),
			} ),
		[ config ]
	);

	const [ productId, setProductId ] = useState( config.productId || 0 );
	const [ variationId, setVariationId ] = useState( 0 );
	const [ productPickerList, setProductPickerList ] = useState( [] );
	const [ product, setProduct ] = useState( null );
	const [ brandKit, setBrandKit ] = useState( DEFAULT_BRAND_KIT );
	const [ templates, setTemplates ] = useState( [] );
	const [ styles, setStyles ] = useState( [] );
	const [ history, setHistory ] = useState( [] );
	const [ activeTemplateId, setActiveTemplateId ] = useState( 'price-hero' );
	const [ activeStyleId, setActiveStyleId ] = useState( 'bold-sale' );
	const [ ratio, setRatio ] = useState( '4:5' );
	const [ showSafeZones, setShowSafeZones ] = useState( false );
	const [ promoCode, setPromoCode ] = useState( '' );

	// Undo / Redo override stack.
	const [ undoStack, setUndoStack ] = useState( [ {} ] );
	const [ undoIndex, setUndoIndex ] = useState( 0 );
	const overrides = useMemo(
		() => undoStack[ undoIndex ] || {},
		[ undoStack, undoIndex ]
	);

	const [ selectedLayerId, setSelectedLayerId ] = useState( null );
	const [ layoutMap, setLayoutMap ] = useState( {} );
	const [ snapGuides, setSnapGuides ] = useState( { v: null, h: null } );
	const [ loading, setLoading ] = useState( true );
	const [ busyText, setBusyText ] = useState( '' );
	const [ notice, setNotice ] = useState( null );
	const [ customName, setCustomName ] = useState( '' );

	const stageCanvasRef = useRef( null );
	const dragRef = useRef( null );

	const pushOverrides = useCallback(
		( nextOverrides ) => {
			setUndoStack( ( prev ) => {
				const sliced = prev.slice( 0, undoIndex + 1 );
				return [ ...sliced, nextOverrides ].slice( -40 );
			} );
			setUndoIndex( ( prev ) => Math.min( prev + 1, 39 ) );
		},
		[ undoIndex ]
	);

	const canUndo = undoIndex > 0;
	const canRedo = undoIndex < undoStack.length - 1;

	const handleUndo = useCallback( () => {
		setUndoIndex( ( idx ) => Math.max( 0, idx - 1 ) );
	}, [] );

	const handleRedo = useCallback( () => {
		setUndoIndex( ( idx ) => Math.min( undoStack.length - 1, idx + 1 ) );
	}, [ undoStack.length ] );

	// Initial bootstrap load.
	useEffect( () => {
		Promise.all( [
			fetchBrandKit(),
			fetchTemplates(),
			fetchProductsList( { per_page: 25 } ),
		] )
			.then( ( [ kitRes, tplRes, listRes ] ) => {
				setBrandKit( kitRes );
				setTemplates( tplRes.templates || [] );
				setStyles( tplRes.styles || [] );
				const items = listRes.items || [];
				setProductPickerList( items );
				if ( ! config.productId && items.length > 0 ) {
					setProductId( items[ 0 ].id );
				}
			} )
			.catch( ( err ) => {
				setNotice( {
					status: 'error',
					text:
						err.message ||
						__(
							'Could not load editor resources.',
							'abdelhamed-product-ad-studio'
						),
				} );
			} )
			.finally( () => setLoading( false ) );
	}, [ config.productId ] );

	// Load selected product + variation + saved history.
	useEffect( () => {
		if ( ! productId ) {
			return;
		}
		Promise.all( [
			fetchProduct( productId, variationId ),
			fetchCreatives( productId ),
		] )
			.then( ( [ prodRes, histRes ] ) => {
				setProduct( prodRes );
				setHistory( histRes.items || [] );
			} )
			.catch( ( err ) => {
				setNotice( {
					status: 'error',
					text:
						err.message ||
						__(
							'Could not load product details.',
							'abdelhamed-product-ad-studio'
						),
				} );
			} );
	}, [ productId, variationId ] );

	const promo = useMemo(
		() =>
			promoCode.trim() ? { code: promoCode.trim().toUpperCase() } : {},
		[ promoCode ]
	);

	const copy = useMemo(
		() => buildCopy( product || {}, brandKit, config.locale ),
		[ product, brandKit, config.locale ]
	);

	const socialTemplates = useMemo( () => {
		const ctx = { product: product || {}, copy, promo };
		return templates.filter(
			( t ) =>
				t.kind === 'social' &&
				meetsTemplateRequirements( t.requires || [], ctx )
		);
	}, [ templates, product, copy, promo ] );

	const activeTemplate = useMemo( () => {
		return (
			socialTemplates.find( ( t ) => t.id === activeTemplateId ) ||
			socialTemplates[ 0 ] ||
			null
		);
	}, [ socialTemplates, activeTemplateId ] );

	const activeStyle = useMemo( () => {
		return (
			styles.find( ( s ) => s.id === activeStyleId ) || styles[ 0 ] || {}
		);
	}, [ styles, activeStyleId ] );

	const effectiveRatio = useMemo( () => {
		if ( activeTemplate && ! activeTemplate.ratios.includes( ratio ) ) {
			return activeTemplate.ratios[ 0 ];
		}
		return ratio;
	}, [ activeTemplate, ratio ] );

	const previewScale = useMemo( () => {
		const dims = RATIOS[ effectiveRatio ] || RATIOS[ '1:1' ];
		return Math.min( 520 / dims.width, 560 / dims.height );
	}, [ effectiveRatio ] );

	// Main stage Canvas2D render.
	useEffect( () => {
		if ( ! activeTemplate || ! product || ! stageCanvasRef.current ) {
			return;
		}
		engine
			.render( {
				template: activeTemplate,
				style: activeStyle,
				ratio: effectiveRatio,
				product,
				brandKit,
				overrides,
				scale: previewScale,
				promo,
				copy,
				isRtl: config.isRtl,
				showSafeZones,
				canvas: stageCanvasRef.current,
			} )
			.then( ( res ) => {
				setLayoutMap( res.layout || {} );
			} )
			.catch( () => {} );
	}, [
		engine,
		activeTemplate,
		activeStyle,
		effectiveRatio,
		product,
		brandKit,
		overrides,
		previewScale,
		promo,
		copy,
		config.isRtl,
		showSafeZones,
	] );

	// Keyboard shortcuts: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, and Arrow key layer nudge.
	useEffect( () => {
		const onKeyDown = ( e ) => {
			const targetTag = e.target && e.target.tagName;
			if (
				targetTag &&
				[ 'INPUT', 'TEXTAREA', 'SELECT' ].includes( targetTag )
			) {
				return;
			}
			const isMod = e.metaKey || e.ctrlKey;
			if ( isMod && e.key.toLowerCase() === 'z' ) {
				e.preventDefault();
				if ( e.shiftKey ) {
					handleRedo();
				} else {
					handleUndo();
				}
				return;
			}

			if (
				selectedLayerId &&
				activeTemplate &&
				[ 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight' ].includes(
					e.key
				)
			) {
				e.preventDefault();
				const base = activeTemplate.layers.find(
					( l ) => l.id === selectedLayerId
				);
				if ( ! base ) {
					return;
				}
				const merged = mergeLayer(
					base,
					effectiveRatio,
					overrides[ selectedLayerId ]
				);
				const step = e.shiftKey ? 0.02 : 0.005;
				const dirMult =
					config.isRtl && merged.mirror !== false ? -1 : 1;
				let nx = merged.frame.x;
				let ny = merged.frame.y;
				if ( e.key === 'ArrowLeft' ) {
					nx -= step * dirMult;
				} else if ( e.key === 'ArrowRight' ) {
					nx += step * dirMult;
				} else if ( e.key === 'ArrowUp' ) {
					ny -= step;
				} else if ( e.key === 'ArrowDown' ) {
					ny += step;
				}
				pushOverrides( {
					...overrides,
					[ selectedLayerId ]: {
						...( overrides[ selectedLayerId ] || {} ),
						frame: {
							...( ( overrides[ selectedLayerId ] &&
								overrides[ selectedLayerId ].frame ) ||
								{} ),
							x: Math.max( 0.02, Math.min( 0.98, nx ) ),
							y: Math.max( 0.02, Math.min( 0.98, ny ) ),
						},
					},
				} );
			}
		};
		window.addEventListener( 'keydown', onKeyDown );
		return () => window.removeEventListener( 'keydown', onKeyDown );
	}, [
		handleUndo,
		handleRedo,
		selectedLayerId,
		activeTemplate,
		effectiveRatio,
		overrides,
		config.isRtl,
		pushOverrides,
	] );

	// Direct manipulation pointer drag & resize over engine layout boxes.
	const handleStagePointerDown = ( e ) => {
		if ( ! stageCanvasRef.current || ! activeTemplate ) {
			return;
		}
		const rect = stageCanvasRef.current.getBoundingClientRect();
		const px = e.clientX - rect.left;
		const py = e.clientY - rect.top;

		// Hit-test topmost layer first (reverse render order).
		const entries = Object.values( layoutMap ).reverse();
		const hit = entries.find(
			( entry ) =>
				px >= entry.box.x &&
				px <= entry.box.x + entry.box.w &&
				py >= entry.box.y &&
				py <= entry.box.y + entry.box.h
		);

		if ( ! hit ) {
			setSelectedLayerId( null );
			return;
		}

		setSelectedLayerId( hit.id );
		const baseLayer = activeTemplate.layers.find(
			( l ) => l.id === hit.id
		);
		if ( ! baseLayer ) {
			return;
		}
		const merged = mergeLayer(
			baseLayer,
			effectiveRatio,
			overrides[ hit.id ]
		);
		dragRef.current = {
			mode: 'move',
			layerId: hit.id,
			startX: e.clientX,
			startY: e.clientY,
			stageW: rect.width,
			stageH: rect.height,
			origFrame: { ...merged.frame },
			mirror: merged.mirror,
		};
	};

	const handleResizePointerDown = ( e, layerId ) => {
		e.stopPropagation();
		if ( ! stageCanvasRef.current || ! activeTemplate ) {
			return;
		}
		const baseLayer = activeTemplate.layers.find(
			( l ) => l.id === layerId
		);
		if ( ! baseLayer ) {
			return;
		}
		const rect = stageCanvasRef.current.getBoundingClientRect();
		const merged = mergeLayer(
			baseLayer,
			effectiveRatio,
			overrides[ layerId ]
		);
		dragRef.current = {
			mode: 'resize',
			layerId,
			startX: e.clientX,
			startY: e.clientY,
			stageW: rect.width,
			stageH: rect.height,
			origFrame: { ...merged.frame },
			mirror: merged.mirror,
		};
	};

	const handleStagePointerMove = ( e ) => {
		const drag = dragRef.current;
		if ( ! drag ) {
			return;
		}
		const dx = ( e.clientX - drag.startX ) / drag.stageW;
		const dy = ( e.clientY - drag.startY ) / drag.stageH;

		if ( drag.mode === 'move' ) {
			const dirMult = config.isRtl && drag.mirror !== false ? -1 : 1;
			let nx = Math.max(
				0.02,
				Math.min( 0.98, drag.origFrame.x + dx * dirMult )
			);
			let ny = Math.max( 0.02, Math.min( 0.98, drag.origFrame.y + dy ) );

			// Snap to horizontal / vertical center lines within 1.5%.
			let snapV = null;
			let snapH = null;
			if ( Math.abs( nx - 0.5 ) < 0.015 ) {
				nx = 0.5;
				snapV = 50;
			}
			if ( Math.abs( ny - 0.5 ) < 0.015 ) {
				ny = 0.5;
				snapH = 50;
			}
			setSnapGuides( { v: snapV, h: snapH } );

			setUndoStack( ( prev ) => {
				const copyStack = [ ...prev ];
				const current = copyStack[ undoIndex ] || {};
				copyStack[ undoIndex ] = {
					...current,
					[ drag.layerId ]: {
						...( current[ drag.layerId ] || {} ),
						frame: {
							...( ( current[ drag.layerId ] &&
								current[ drag.layerId ].frame ) ||
								{} ),
							x: Number( nx.toFixed( 4 ) ),
							y: Number( ny.toFixed( 4 ) ),
						},
					},
				};
				return copyStack;
			} );
		} else if ( drag.mode === 'resize' ) {
			const nw = Math.max( 0.08, Math.min( 1.0, drag.origFrame.w + dx ) );
			const nh = Math.max( 0.04, Math.min( 1.0, drag.origFrame.h + dy ) );
			setUndoStack( ( prev ) => {
				const copyStack = [ ...prev ];
				const current = copyStack[ undoIndex ] || {};
				copyStack[ undoIndex ] = {
					...current,
					[ drag.layerId ]: {
						...( current[ drag.layerId ] || {} ),
						frame: {
							...( ( current[ drag.layerId ] &&
								current[ drag.layerId ].frame ) ||
								{} ),
							w: Number( nw.toFixed( 4 ) ),
							h: Number( nh.toFixed( 4 ) ),
						},
					},
				};
				return copyStack;
			} );
		}
	};

	const handleStagePointerUp = () => {
		if ( dragRef.current ) {
			dragRef.current = null;
			setSnapGuides( { v: null, h: null } );
			pushOverrides( { ...overrides } );
		}
	};

	const updateSelectedLayer = ( patch ) => {
		if ( ! selectedLayerId ) {
			return;
		}
		pushOverrides( {
			...overrides,
			[ selectedLayerId ]: {
				...( overrides[ selectedLayerId ] || {} ),
				...patch,
			},
		} );
	};

	const renderFullBlob = async (
		tpl,
		targetRatio,
		format = 'image/jpeg'
	) => {
		const res = await engine.render( {
			template: tpl,
			style: activeStyle,
			ratio: targetRatio,
			product,
			brandKit,
			overrides: tpl.id === activeTemplate.id ? overrides : {},
			scale: 1,
			promo,
			copy,
			isRtl: config.isRtl,
			showSafeZones: false,
		} );
		return engine.export( res, {
			format,
			quality: 0.92,
			release: true,
		} );
	};

	const handleSaveToMediaLibrary = async () => {
		if ( ! activeTemplate || ! product ) {
			return;
		}
		setBusyText(
			__( 'Saving to Media Library…', 'abdelhamed-product-ad-studio' )
		);
		setNotice( null );
		try {
			const blob = await renderFullBlob( activeTemplate, effectiveRatio );
			const filename = buildCreativeFilename( {
				productSlug: product.slug,
				templateId: activeTemplate.id,
				style: activeStyle.id || 'bold-sale',
				ratio: effectiveRatio,
				extension: 'jpg',
			} );
			const saved = await uploadCreative( blob, filename, {
				product_id: product.parent_id || product.id,
				variation_id: product.is_variation ? product.id : 0,
				template_id: activeTemplate.id,
				template_version: activeTemplate.version || 1,
				style: activeStyle.id || 'bold-sale',
				ratio: effectiveRatio,
				kind: 'social',
				price_mode: activeTemplate.price_mode || 'baked',
			} );
			setHistory( ( prev ) => [ saved, ...prev ] );
			setNotice( {
				status: 'success',
				text: __(
					'Creative saved to your WordPress Media Library.',
					'abdelhamed-product-ad-studio'
				),
			} );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Failed to save creative.',
						'abdelhamed-product-ad-studio'
					),
			} );
		} finally {
			setBusyText( '' );
		}
	};

	const handleDownloadZip = async ( abPack = false ) => {
		if ( ! activeTemplate || ! product ) {
			return;
		}
		setBusyText(
			abPack
				? __(
						'Generating A/B Test Pack ZIP…',
						'abdelhamed-product-ad-studio'
				  )
				: __( 'Exporting ZIP pack…', 'abdelhamed-product-ad-studio' )
		);
		setNotice( null );
		try {
			const zip = new JSZip();
			if ( abPack ) {
				const angles = [
					'price-hero',
					'real-review',
					'limited-stock',
					'trust-badges',
				]
					.map( ( id ) =>
						socialTemplates.find( ( t ) => t.id === id )
					)
					.filter( Boolean )
					.slice( 0, 3 );
				const targets = angles.length > 0 ? angles : [ activeTemplate ];
				const packRatios = [ '1:1', '4:5', '9:16' ];
				for ( const tpl of targets ) {
					for ( const r of packRatios ) {
						if ( ! tpl.ratios.includes( r ) ) {
							continue;
						}
						const blob = await renderFullBlob( tpl, r );
						const fname = buildCreativeFilename( {
							productSlug: product.slug,
							templateId: tpl.id,
							style: activeStyle.id || 'bold-sale',
							ratio: r,
							extension: 'jpg',
						} );
						zip.file(
							`${ r.replace( ':', 'x' ) }/${ fname }`,
							blob
						);
					}
				}
				const adCopy = buildAdCopyText(
					product,
					brandKit,
					promo,
					config.isRtl ? 'ar' : 'en'
				);
				zip.file( 'ad-copy.txt', adCopy );
			} else {
				for ( const r of activeTemplate.ratios ) {
					const blob = await renderFullBlob( activeTemplate, r );
					const fname = buildCreativeFilename( {
						productSlug: product.slug,
						templateId: activeTemplate.id,
						style: activeStyle.id || 'bold-sale',
						ratio: r,
						extension: 'jpg',
					} );
					zip.file( fname, blob );
				}
			}

			const zipBlob = await zip.generateAsync( { type: 'blob' } );
			const today = new Date().toISOString().slice( 0, 10 );
			const url = URL.createObjectURL( zipBlob );
			const a = document.createElement( 'a' );
			a.href = url;
			a.download = abPack
				? `${ product.slug }_ab-test-pack_${ today }.zip`
				: `${ product.slug }_creatives_${ today }.zip`;
			a.click();
			URL.revokeObjectURL( url );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Failed to export ZIP.',
						'abdelhamed-product-ad-studio'
					),
			} );
		} finally {
			setBusyText( '' );
		}
	};

	const handleSaveAsTemplate = async () => {
		if ( ! activeTemplate ) {
			return;
		}
		const label = customName.trim() || `${ activeTemplate.name.en } Custom`;
		const customId = `custom-${ Date.now().toString( 36 ) }`;
		const mergedLayers = activeTemplate.layers.map( ( l ) =>
			mergeLayer( l, effectiveRatio, overrides[ l.id ] )
		);
		const payload = {
			...activeTemplate,
			id: customId,
			version: 1,
			name: { ar: label, en: label },
			layers: mergedLayers,
		};
		delete payload.post_id;
		delete payload.is_custom;

		setBusyText(
			__( 'Saving custom template…', 'abdelhamed-product-ad-studio' )
		);
		try {
			const saved = await saveCustomTemplate( payload );
			setTemplates( ( prev ) => [ ...prev, saved ] );
			setActiveTemplateId( saved.id );
			setCustomName( '' );
			setNotice( {
				status: 'success',
				text: __(
					'Saved as your custom template. It now appears in the template grid.',
					'abdelhamed-product-ad-studio'
				),
			} );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Could not save custom template.',
						'abdelhamed-product-ad-studio'
					),
			} );
		} finally {
			setBusyText( '' );
		}
	};

	const selectedBaseLayer = useMemo( () => {
		if ( ! activeTemplate || ! selectedLayerId ) {
			return null;
		}
		const base = activeTemplate.layers.find(
			( l ) => l.id === selectedLayerId
		);
		if ( ! base ) {
			return null;
		}
		return mergeLayer( base, effectiveRatio, overrides[ selectedLayerId ] );
	}, [ activeTemplate, selectedLayerId, effectiveRatio, overrides ] );

	if ( loading ) {
		return (
			<div className="apas-shell">
				<Spinner />
			</div>
		);
	}

	return (
		<div className="apas-shell">
			<div className="apas-topbar">
				<div>
					<h1 className="apas-topbar__title">
						{ __(
							'Product Ad Studio Editor',
							'abdelhamed-product-ad-studio'
						) }
					</h1>
					<p className="apas-topbar__subtitle">
						{ product
							? product.title
							: __(
									'Select a WooCommerce product to generate local social ad creatives.',
									'abdelhamed-product-ad-studio'
							  ) }
					</p>
				</div>
				<div className="apas-topbar__actions">
					{ productPickerList.length > 0 && (
						<SelectControl
							label=""
							aria-label={ __(
								'Switch Product',
								'abdelhamed-product-ad-studio'
							) }
							value={ String( productId ) }
							options={ productPickerList.map( ( p ) => ( {
								label: p.title,
								value: String( p.id ),
							} ) ) }
							onChange={ ( val ) => {
								setVariationId( 0 );
								setProductId( Number( val ) );
							} }
						/>
					) }
					<Button
						variant="secondary"
						disabled={ Boolean( busyText ) || ! product }
						onClick={ () => handleDownloadZip( false ) }
					>
						{ __( 'Download ZIP', 'abdelhamed-product-ad-studio' ) }
					</Button>
					<Button
						variant="secondary"
						disabled={ Boolean( busyText ) || ! product }
						onClick={ () => handleDownloadZip( true ) }
					>
						{ __(
							'A/B Test Pack ZIP',
							'abdelhamed-product-ad-studio'
						) }
					</Button>
					<Button
						variant="primary"
						isBusy={ Boolean( busyText ) }
						disabled={ Boolean( busyText ) || ! product }
						onClick={ handleSaveToMediaLibrary }
					>
						{ busyText ||
							__(
								'Save to Media Library',
								'abdelhamed-product-ad-studio'
							) }
					</Button>
				</div>
			</div>

			{ notice && (
				<Notice
					status={ notice.status }
					onRemove={ () => setNotice( null ) }
				>
					{ notice.text }
				</Notice>
			) }

			<div className="apas-editor-layout">
				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Templates & Style',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<div className="apas-pill-group">
						{ RATIO_LIST.map( ( r ) => (
							<Button
								key={ r }
								size="small"
								variant={
									effectiveRatio === r
										? 'primary'
										: 'secondary'
								}
								onClick={ () => setRatio( r ) }
							>
								{ r }
							</Button>
						) ) }
					</div>

					<SelectControl
						label={ __(
							'Visual Style',
							'abdelhamed-product-ad-studio'
						) }
						value={ activeStyleId }
						options={ styles.map( ( s ) => ( {
							label: config.isRtl ? s.name.ar : s.name.en,
							value: s.id,
						} ) ) }
						onChange={ setActiveStyleId }
					/>

					{ product &&
						product.variations &&
						product.variations.length > 0 && (
							<SelectControl
								label={ __(
									'Product Variation',
									'abdelhamed-product-ad-studio'
								) }
								value={ String( variationId ) }
								options={ [
									{
										label: __(
											'Main Product',
											'abdelhamed-product-ad-studio'
										),
										value: '0',
									},
									...product.variations.map( ( v ) => ( {
										label: v.label,
										value: String( v.id ),
									} ) ),
								] }
								onChange={ ( v ) =>
									setVariationId( Number( v ) )
								}
							/>
						) }

					<TextControl
						label={ __(
							'Optional Promo / Coupon Code',
							'abdelhamed-product-ad-studio'
						) }
						placeholder="SAVE15"
						value={ promoCode }
						onChange={ setPromoCode }
					/>

					{ product &&
						product.active_coupons &&
						product.active_coupons.length > 0 && (
							<div className="apas-pill-group">
								{ product.active_coupons
									.slice( 0, 4 )
									.map( ( c ) => (
										<Button
											key={ c.code }
											size="small"
											variant="tertiary"
											onClick={ () =>
												setPromoCode( c.code )
											}
										>
											{ c.code }
										</Button>
									) ) }
							</div>
						) }

					<div className="apas-templates-grid">
						{ product &&
							socialTemplates.map( ( tpl ) => (
								<TemplateThumb
									key={ tpl.id }
									engine={ engine }
									template={ tpl }
									style={ activeStyle }
									ratio={ effectiveRatio }
									product={ product }
									brandKit={ brandKit }
									promo={ promo }
									copy={ copy }
									isRtl={ config.isRtl }
									selected={
										activeTemplate &&
										activeTemplate.id === tpl.id
									}
									onSelect={ ( t ) => {
										setActiveTemplateId( t.id );
										setSelectedLayerId( null );
										setUndoStack( [ {} ] );
										setUndoIndex( 0 );
									} }
								/>
							) ) }
					</div>
				</div>

				<div className="apas-stage-wrap">
					<div className="apas-stage-toolbar">
						<div className="apas-topbar__actions">
							<Button
								size="small"
								variant="secondary"
								disabled={ ! canUndo }
								onClick={ handleUndo }
							>
								{ __( 'Undo', 'abdelhamed-product-ad-studio' ) }
							</Button>
							<Button
								size="small"
								variant="secondary"
								disabled={ ! canRedo }
								onClick={ handleRedo }
							>
								{ __( 'Redo', 'abdelhamed-product-ad-studio' ) }
							</Button>
							<Button
								size="small"
								variant="tertiary"
								onClick={ () => {
									pushOverrides( {} );
									setSelectedLayerId( null );
								} }
							>
								{ __(
									'Reset Edits',
									'abdelhamed-product-ad-studio'
								) }
							</Button>
						</div>

						<ToggleControl
							label={ __(
								'9:16 Safe Zones / Overlay',
								'abdelhamed-product-ad-studio'
							) }
							checked={ showSafeZones }
							onChange={ setShowSafeZones }
						/>
					</div>

					<div
						className="apas-canvas-stage"
						onPointerMove={ handleStagePointerMove }
						onPointerUp={ handleStagePointerUp }
						onPointerLeave={ handleStagePointerUp }
					>
						<canvas ref={ stageCanvasRef } />
						<div
							className="apas-hit-overlay"
							onPointerDown={ handleStagePointerDown }
						>
							{ snapGuides.v !== null && (
								<div
									className="apas-snap-line-v"
									style={ { left: `${ snapGuides.v }%` } }
								/>
							) }
							{ snapGuides.h !== null && (
								<div
									className="apas-snap-line-h"
									style={ { top: `${ snapGuides.h }%` } }
								/>
							) }
							{ selectedLayerId &&
								layoutMap[ selectedLayerId ] && (
									<div
										className="apas-layer-box"
										style={ {
											left: `${ layoutMap[ selectedLayerId ].box.x }px`,
											top: `${ layoutMap[ selectedLayerId ].box.y }px`,
											width: `${ layoutMap[ selectedLayerId ].box.w }px`,
											height: `${ layoutMap[ selectedLayerId ].box.h }px`,
										} }
									>
										<div
											className="apas-resize-handle apas-resize-handle--se"
											onPointerDown={ ( ev ) =>
												handleResizePointerDown(
													ev,
													selectedLayerId
												)
											}
										/>
									</div>
								) }
						</div>
					</div>
				</div>

				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Layer Properties',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					{ ! selectedBaseLayer ? (
						<p className="apas-topbar__subtitle">
							{ __(
								'Click any layer on the canvas to drag, resize, nudge with arrow keys, or edit its properties.',
								'abdelhamed-product-ad-studio'
							) }
						</p>
					) : (
						<div>
							<p>
								<strong>{ selectedBaseLayer.id }</strong> (
								{ selectedBaseLayer.type })
							</p>

							<ToggleControl
								label={ __(
									'Visible',
									'abdelhamed-product-ad-studio'
								) }
								checked={ selectedBaseLayer.hidden !== true }
								onChange={ ( visible ) =>
									updateSelectedLayer( {
										hidden: ! visible,
									} )
								}
							/>

							{ ( selectedBaseLayer.type === 'text' ||
								selectedBaseLayer.type === 'badge' ) && (
								<TextControl
									label={ __(
										'Text Content',
										'abdelhamed-product-ad-studio'
									) }
									value={ selectedBaseLayer.text || '' }
									onChange={ ( text ) =>
										updateSelectedLayer( { text } )
									}
								/>
							) }

							{ selectedBaseLayer.type === 'badge' && (
								<SelectControl
									label={ __(
										'Badge Shape',
										'abdelhamed-product-ad-studio'
									) }
									value={
										selectedBaseLayer.element || 'pill'
									}
									options={ BADGE_ELEMENT_OPTIONS }
									onChange={ ( element ) =>
										updateSelectedLayer( { element } )
									}
								/>
							) }

							{ ( selectedBaseLayer.type === 'text' ||
								selectedBaseLayer.type === 'shape' ||
								selectedBaseLayer.type === 'badge' ) && (
								<SelectControl
									label={ __(
										'Color Token',
										'abdelhamed-product-ad-studio'
									) }
									value={
										( selectedBaseLayer.color &&
											selectedBaseLayer.color.value ) ||
										( selectedBaseLayer.fill &&
											selectedBaseLayer.fill.value ) ||
										'primary'
									}
									options={ COLOR_TOKEN_OPTIONS }
									onChange={ ( val ) => {
										const prop =
											selectedBaseLayer.type === 'text'
												? 'color'
												: 'fill';
										updateSelectedLayer( {
											[ prop ]: {
												type: 'token',
												value: val,
											},
										} );
									} }
								/>
							) }

							{ selectedBaseLayer.type === 'image' &&
								product &&
								product.gallery_items &&
								product.gallery_items.length > 0 && (
									<SelectControl
										label={ __(
											'Image Source',
											'abdelhamed-product-ad-studio'
										) }
										value={
											selectedBaseLayer.src ||
											product.image_url
										}
										options={ [
											{
												label: __(
													'Main Product Image',
													'abdelhamed-product-ad-studio'
												),
												value: product.image_url,
											},
											...product.gallery_items.map(
												( g, idx ) => ( {
													label: `${ __(
														'Gallery Image',
														'abdelhamed-product-ad-studio'
													) } #${ idx + 1 }`,
													value: g.url,
												} )
											),
										] }
										onChange={ ( src ) =>
											updateSelectedLayer( { src } )
										}
									/>
								) }
						</div>
					) }

					<hr />

					<h3 className="apas-panel__title">
						{ __(
							'Save as My Template',
							'abdelhamed-product-ad-studio'
						) }
					</h3>
					<TextControl
						label={ __(
							'Template Name',
							'abdelhamed-product-ad-studio'
						) }
						value={ customName }
						onChange={ setCustomName }
					/>
					<div className="apas-topbar__actions">
						<Button
							variant="secondary"
							disabled={ Boolean( busyText ) || ! activeTemplate }
							onClick={ handleSaveAsTemplate }
						>
							{ __(
								'Save Template',
								'abdelhamed-product-ad-studio'
							) }
						</Button>
						{ activeTemplate &&
							activeTemplate.is_custom &&
							activeTemplate.post_id && (
								<Button
									variant="tertiary"
									isDestructive
									onClick={ async () => {
										await deleteCustomTemplate(
											activeTemplate.post_id
										);
										setTemplates( ( prev ) =>
											prev.filter(
												( t ) =>
													t.post_id !==
													activeTemplate.post_id
											)
										);
										setActiveTemplateId( 'price-hero' );
									} }
								>
									{ __(
										'Delete',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							) }
					</div>

					<hr />

					<h3 className="apas-panel__title">
						{ __(
							'Saved History',
							'abdelhamed-product-ad-studio'
						) }{ ' ' }
						({ history.length })
					</h3>
					<div className="apas-history-grid">
						{ history.slice( 0, 9 ).map( ( item ) => (
							<div key={ item.id } className="apas-history-item">
								<a
									href={ item.url }
									target="_blank"
									rel="noopener noreferrer"
								>
									<img
										src={ item.thumb_url || item.url }
										alt=""
									/>
								</a>
								<Button
									size="small"
									variant="tertiary"
									isDestructive
									style={ { width: '100%' } }
									onClick={ async () => {
										await deleteCreative( item.id );
										setHistory( ( prev ) =>
											prev.filter(
												( h ) => h.id !== item.id
											)
										);
									} }
								>
									{ __(
										'Delete',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>
						) ) }
					</div>
				</div>
			</div>
		</div>
	);
}

mountScreen( <EditorApp /> );
