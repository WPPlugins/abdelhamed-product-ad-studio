import {
	Button,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { createEngine } from '../engine';
import { DEFAULT_BRAND_KIT } from '../engine/constants';
import {
	createAuthenticatedImageLoader,
	fetchBrandKit,
	fetchProduct,
	fetchProductsList,
	fetchSettings,
	fetchTemplates,
	uploadCatalogSet,
} from '../shared/api';
import { readScreenConfig } from '../shared/config';
import { buildCopy, buildCreativeFilename } from '../shared/copy';
import { mountScreen } from '../shared/mountScreen';
import '../shared/admin.css';

const STORAGE_KEY = 'apas_catalog_queue_v1';
const CATALOG_RATIOS = [ '1:1', '4:5', '9:16' ];

function readSavedQueue() {
	try {
		const raw = window.localStorage.getItem( STORAGE_KEY );
		return raw ? JSON.parse( raw ) : null;
	} catch ( _err ) {
		return null;
	}
}

function writeSavedQueue( state ) {
	try {
		if ( ! state ) {
			window.localStorage.removeItem( STORAGE_KEY );
		} else {
			window.localStorage.setItem( STORAGE_KEY, JSON.stringify( state ) );
		}
	} catch ( _err ) {
		// Safe no-op when private browsing disables localStorage.
	}
}

function SamplePreviewTile( {
	engine,
	item,
	template,
	style,
	brandKit,
	isRtl,
	locale,
} ) {
	const canvasRef = useRef( null );

	useEffect( () => {
		if ( ! engine || ! template || ! item || ! canvasRef.current ) {
			return;
		}
		let active = true;
		fetchProduct( item.id )
			.then( ( prod ) => {
				if ( ! active || ! canvasRef.current ) {
					return;
				}
				const copy = buildCopy( prod, brandKit, locale );
				return engine.render( {
					template,
					style,
					ratio: '1:1',
					product: prod,
					brandKit,
					scale: 0.24,
					copy,
					isRtl,
					canvas: canvasRef.current,
				} );
			} )
			.catch( () => {} );

		return () => {
			active = false;
		};
	}, [ engine, item, template, style, brandKit, isRtl, locale ] );

	return (
		<div className="apas-catalog-preview-card">
			<canvas ref={ canvasRef } width="259" height="259" />
			<div className="apas-template-card__label">{ item.title }</div>
			<span className={ `apas-badge apas-badge--${ item.status }` }>
				{ item.status }
			</span>
		</div>
	);
}

function CatalogStudioApp() {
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

	const [ brandKit, setBrandKit ] = useState( DEFAULT_BRAND_KIT );
	const [ settings, setSettings ] = useState( {
		catalog_price_mode: 'meta_overlay',
		jpeg_quality: 0.9,
	} );
	const [ templates, setTemplates ] = useState( [] );
	const [ styles, setStyles ] = useState( [] );
	const [ categories, setCategories ] = useState( [] );
	const [ tags, setTags ] = useState( [] );
	const [ items, setItems ] = useState( [] );
	const [ totalItems, setTotalItems ] = useState( 0 );

	const [ category, setCategory ] = useState( '' );
	const [ tag, setTag ] = useState( '' );
	const [ statusFilter, setStatusFilter ] = useState(
		config.status || 'all'
	);
	const [ search, setSearch ] = useState( '' );
	const [ templateId, setTemplateId ] = useState( 'brand-frame' );
	const [ styleId, setStyleId ] = useState( 'bold-sale' );
	const [ priceMode, setPriceMode ] = useState( 'meta_overlay' );
	const [ smartSaleRule, setSmartSaleRule ] = useState( false );

	const [ loading, setLoading ] = useState( true );
	const [ notice, setNotice ] = useState( null );

	// Queue execution state.
	const [ running, setRunning ] = useState( false );
	const [ paused, setPaused ] = useState( false );
	const [ doneIds, setDoneIds ] = useState( [] );
	const [ errors, setErrors ] = useState( [] );
	const [ queueTotal, setQueueTotal ] = useState( 0 );
	const [ avgMs, setAvgMs ] = useState( 0 );
	const [ savedQueueBanner, setSavedQueueBanner ] = useState( () =>
		readSavedQueue()
	);

	const pausedRef = useRef( false );
	const cancelledRef = useRef( false );

	useEffect( () => {
		Promise.all( [ fetchBrandKit(), fetchSettings(), fetchTemplates() ] )
			.then( ( [ kitRes, setRes, tplRes ] ) => {
				setBrandKit( kitRes );
				setSettings( setRes );
				setPriceMode( setRes.catalog_price_mode || 'meta_overlay' );
				setTemplates( tplRes.templates || [] );
				setStyles( tplRes.styles || [] );
			} )
			.catch( ( err ) => {
				setNotice( {
					status: 'error',
					text:
						err.message ||
						__(
							'Could not load Catalog Studio resources.',
							'abdelhamed-product-ad-studio'
						),
				} );
			} )
			.finally( () => setLoading( false ) );
	}, [] );

	const loadScopeItems = async () => {
		try {
			const res = await fetchProductsList( {
				category,
				tag,
				status: statusFilter,
				ids: config.initialIds || '',
				search,
				per_page: 50,
				include_terms: 1,
			} );
			setItems( res.items || [] );
			setTotalItems( res.total || ( res.items || [] ).length );
			if ( res.categories ) {
				setCategories( res.categories );
			}
			if ( res.tags ) {
				setTags( res.tags );
			}
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Failed to load products.',
						'abdelhamed-product-ad-studio'
					),
			} );
		}
	};

	useEffect( () => {
		if ( ! loading ) {
			loadScopeItems();
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [ loading, category, tag, statusFilter, search ] );

	const catalogTemplates = useMemo(
		() => templates.filter( ( t ) => t.kind === 'catalog' ),
		[ templates ]
	);

	const activeTemplate = useMemo(
		() =>
			catalogTemplates.find( ( t ) => t.id === templateId ) ||
			catalogTemplates[ 0 ] ||
			null,
		[ catalogTemplates, templateId ]
	);

	const saleTemplate = useMemo(
		() =>
			catalogTemplates.find( ( t ) => t.id === 'sale-burst' ) ||
			activeTemplate,
		[ catalogTemplates, activeTemplate ]
	);

	const activeStyle = useMemo(
		() => styles.find( ( s ) => s.id === styleId ) || styles[ 0 ] || {},
		[ styles, styleId ]
	);

	const processSingleItem = async ( item ) => {
		const start = window.performance.now();
		const prod = await fetchProduct( item.id );
		const chosenTpl =
			smartSaleRule && prod.on_sale && saleTemplate
				? saleTemplate
				: activeTemplate;
		const effectivePriceMode =
			chosenTpl.price_mode === 'baked' ? 'baked' : priceMode;
		const copy = buildCopy( prod, brandKit, config.locale );

		const blobsByRatio = {};
		for ( const r of CATALOG_RATIOS ) {
			const renderRes = await engine.render( {
				template: chosenTpl,
				style: activeStyle,
				ratio: r,
				product: prod,
				brandKit,
				scale: 1,
				copy,
				isRtl: config.isRtl,
			} );
			const blob = await engine.export( renderRes, {
				format: 'image/jpeg',
				quality: settings.jpeg_quality || 0.9,
				release: true,
			} );
			blobsByRatio[ r ] = {
				blob,
				filename: buildCreativeFilename( {
					productSlug: prod.slug,
					templateId: chosenTpl.id,
					style: activeStyle.id || 'bold-sale',
					ratio: r,
					extension: 'jpg',
				} ),
			};
			// Yield to browser event loop between ratios (SPEC.md §5.4).
			await new Promise( ( resolve ) => window.setTimeout( resolve, 0 ) );
		}

		await uploadCatalogSet( item.id, blobsByRatio, {
			template_id: chosenTpl.id,
			template_version: chosenTpl.version || 1,
			style: activeStyle.id || 'bold-sale',
			price_mode: effectivePriceMode,
		} );

		return window.performance.now() - start;
	};

	const runQueue = async ( targetItems, previouslyDone = [] ) => {
		if ( ! activeTemplate || targetItems.length === 0 ) {
			return;
		}
		pausedRef.current = false;
		cancelledRef.current = false;
		setRunning( true );
		setPaused( false );
		setSavedQueueBanner( null );
		setErrors( [] );

		const completedSet = new Set( previouslyDone );
		const pending = targetItems.filter(
			( item ) =>
				! completedSet.has( item.id ) &&
				! ( statusFilter !== 'all' && item.status === 'fresh' )
		);

		setQueueTotal( targetItems.length );
		setDoneIds( Array.from( completedSet ) );

		let cursor = 0;
		let totalTime = 0;
		let processedCount = 0;

		const persistProgress = () => {
			writeSavedQueue( {
				templateId,
				styleId,
				priceMode,
				statusFilter,
				doneIds: Array.from( completedSet ),
				total: targetItems.length,
			} );
		};

		const worker = async () => {
			while ( cursor < pending.length && ! cancelledRef.current ) {
				while ( pausedRef.current && ! cancelledRef.current ) {
					await new Promise( ( resolve ) =>
						window.setTimeout( resolve, 200 )
					);
				}
				if ( cancelledRef.current ) {
					break;
				}
				const currentItem = pending[ cursor++ ];
				if ( ! currentItem ) {
					break;
				}
				try {
					const elapsed = await processSingleItem( currentItem );
					totalTime += elapsed;
					processedCount += 1;
					setAvgMs( Math.round( totalTime / processedCount ) );
					completedSet.add( currentItem.id );
					setDoneIds( Array.from( completedSet ) );
					persistProgress();
				} catch ( err ) {
					setErrors( ( prev ) => [
						...prev,
						{
							item: currentItem,
							message:
								err.message ||
								__(
									'Generation failed.',
									'abdelhamed-product-ad-studio'
								),
						},
					] );
				}
			}
		};

		// Concurrency 2 per SPEC.md §5.4 & §9.1.
		await Promise.all( [ worker(), worker() ] );

		if ( ! cancelledRef.current ) {
			writeSavedQueue( null );
			setNotice( {
				status: 'success',
				text: __(
					'Catalog batch run finished. Your catalog images and Meta feed queue are up to date.',
					'abdelhamed-product-ad-studio'
				),
			} );
			await loadScopeItems();
		}

		setRunning( false );
		setPaused( false );
	};

	const retryErrorItem = async ( errEntry ) => {
		try {
			await processSingleItem( errEntry.item );
			setErrors( ( prev ) =>
				prev.filter( ( e ) => e.item.id !== errEntry.item.id )
			);
			setDoneIds( ( prev ) => [ ...prev, errEntry.item.id ] );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Retry failed for this item.',
						'abdelhamed-product-ad-studio'
					),
			} );
		}
	};

	const progressPct =
		queueTotal > 0
			? Math.min(
					100,
					Math.round( ( doneIds.length / queueTotal ) * 100 )
			  )
			: 0;
	const remainingCount = Math.max( 0, queueTotal - doneIds.length );
	const etaSec =
		avgMs > 0 ? Math.ceil( ( remainingCount * avgMs ) / 2000 ) : 0;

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
							'Catalog Studio',
							'abdelhamed-product-ad-studio'
						) }
					</h1>
					<p className="apas-topbar__subtitle">
						{ __(
							'Bulk-generate 1:1, 4:5, and 9:16 Meta catalog ad images locally in your browser without changing product photos.',
							'abdelhamed-product-ad-studio'
						) }
					</p>
				</div>
				<div className="apas-topbar__actions">
					{ ! running ? (
						<Button
							variant="primary"
							disabled={ items.length === 0 || ! activeTemplate }
							onClick={ () => runQueue( items, [] ) }
						>
							{ `${ __(
								'Generate Catalog Images',
								'abdelhamed-product-ad-studio'
							) } (${ items.length })` }
						</Button>
					) : (
						<>
							<Button
								variant="secondary"
								onClick={ () => {
									pausedRef.current = ! pausedRef.current;
									setPaused( pausedRef.current );
								} }
							>
								{ paused
									? __(
											'Resume',
											'abdelhamed-product-ad-studio'
									  )
									: __(
											'Pause',
											'abdelhamed-product-ad-studio'
									  ) }
							</Button>
							<Button
								variant="tertiary"
								isDestructive
								onClick={ () => {
									cancelledRef.current = true;
									setRunning( false );
								} }
							>
								{ __(
									'Cancel',
									'abdelhamed-product-ad-studio'
								) }
							</Button>
						</>
					) }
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

			{ savedQueueBanner && ! running && (
				<Notice
					status="info"
					onRemove={ () => {
						writeSavedQueue( null );
						setSavedQueueBanner( null );
					} }
				>
					{ `${ __(
						'Unfinished catalog run found:',
						'abdelhamed-product-ad-studio'
					) } ${ savedQueueBanner.doneIds.length } / ${
						savedQueueBanner.total
					}` }{ ' ' }
					<Button
						size="small"
						variant="primary"
						onClick={ () =>
							runQueue( items, savedQueueBanner.doneIds || [] )
						}
					>
						{ __(
							'Resume Previous Run',
							'abdelhamed-product-ad-studio'
						) }
					</Button>
				</Notice>
			) }

			<div className="apas-grid-2">
				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'1. Product Scope',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<SelectControl
						label={ __(
							'Catalog Status',
							'abdelhamed-product-ad-studio'
						) }
						value={ statusFilter }
						options={ [
							{
								label: __(
									'All items',
									'abdelhamed-product-ad-studio'
								),
								value: 'all',
							},
							{
								label: __(
									'Missing catalog images',
									'abdelhamed-product-ad-studio'
								),
								value: 'missing',
							},
							{
								label: __(
									'Stale (out of date)',
									'abdelhamed-product-ad-studio'
								),
								value: 'stale',
							},
							{
								label: __(
									'Fresh (up to date)',
									'abdelhamed-product-ad-studio'
								),
								value: 'fresh',
							},
						] }
						onChange={ setStatusFilter }
					/>

					<SelectControl
						label={ __(
							'Category',
							'abdelhamed-product-ad-studio'
						) }
						value={ category }
						options={ [
							{
								label: __(
									'All categories',
									'abdelhamed-product-ad-studio'
								),
								value: '',
							},
							...categories.map( ( c ) => ( {
								label: `${ c.name } (${ c.count })`,
								value: c.slug,
							} ) ),
						] }
						onChange={ setCategory }
					/>

					<SelectControl
						label={ __( 'Tag', 'abdelhamed-product-ad-studio' ) }
						value={ tag }
						options={ [
							{
								label: __(
									'All tags',
									'abdelhamed-product-ad-studio'
								),
								value: '',
							},
							...tags.map( ( t ) => ( {
								label: `${ t.name } (${ t.count })`,
								value: t.slug,
							} ) ),
						] }
						onChange={ setTag }
					/>

					<TextControl
						label={ __(
							'Search Products',
							'abdelhamed-product-ad-studio'
						) }
						value={ search }
						onChange={ setSearch }
					/>

					<p className="apas-topbar__subtitle">
						{ `${ __(
							'Matched items (incl. variations with own image):',
							'abdelhamed-product-ad-studio'
						) } ${ totalItems }` }
					</p>
				</div>

				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'2. Catalog Template & Style',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<SelectControl
						label={ __(
							'Catalog Template',
							'abdelhamed-product-ad-studio'
						) }
						value={ templateId }
						options={ catalogTemplates.map( ( t ) => ( {
							label: config.isRtl ? t.name.ar : t.name.en,
							value: t.id,
						} ) ) }
						onChange={ setTemplateId }
					/>

					<SelectControl
						label={ __(
							'Visual Style',
							'abdelhamed-product-ad-studio'
						) }
						value={ styleId }
						options={ styles.map( ( s ) => ( {
							label: config.isRtl ? s.name.ar : s.name.en,
							value: s.id,
						} ) ) }
						onChange={ setStyleId }
					/>

					<SelectControl
						label={ __(
							'Price Mode',
							'abdelhamed-product-ad-studio'
						) }
						value={ priceMode }
						options={ [
							{
								label: __(
									'Meta Dynamic Price Overlay (Recommended)',
									'abdelhamed-product-ad-studio'
								),
								value: 'meta_overlay',
							},
							{
								label: __(
									'Baked into image',
									'abdelhamed-product-ad-studio'
								),
								value: 'baked',
							},
							{
								label: __(
									'None',
									'abdelhamed-product-ad-studio'
								),
								value: 'none',
							},
						] }
						onChange={ setPriceMode }
					/>

					<ToggleControl
						label={ __(
							'Smart Sale Rule: automatically apply Sale Burst template to discounted products',
							'abdelhamed-product-ad-studio'
						) }
						checked={ smartSaleRule }
						onChange={ setSmartSaleRule }
					/>

					<div className="apas-guardrail-box">
						{ __(
							"Catalog images are for ads. Don't use them as the main image in Google Merchant Center — Google requires the main image to show the product itself. Use a separate ad catalog or product set if you also run Meta Shops.",
							'abdelhamed-product-ad-studio'
						) }
					</div>
				</div>
			</div>

			{ ( running || doneIds.length > 0 || errors.length > 0 ) && (
				<div
					className="apas-panel"
					style={ { marginBlockStart: '16px' } }
				>
					<h2 className="apas-panel__title">
						{ __(
							'Generation Progress',
							'abdelhamed-product-ad-studio'
						) }{ ' ' }
						— { doneIds.length } / { queueTotal } ({ progressPct }%)
					</h2>
					<div className="apas-progress-bar">
						<div
							className="apas-progress-bar__fill"
							style={ { width: `${ progressPct }%` } }
						/>
					</div>
					{ avgMs > 0 && (
						<p className="apas-topbar__subtitle">
							{ `${ __(
								'Speed:',
								'abdelhamed-product-ad-studio'
							) } ~${ avgMs } ms/item` }
							{ running && etaSec > 0
								? ` • ${ __(
										'ETA:',
										'abdelhamed-product-ad-studio'
								  ) } ~${ etaSec }s`
								: '' }
						</p>
					) }

					{ errors.length > 0 && (
						<div>
							<h3>
								{ __(
									'Item Errors',
									'abdelhamed-product-ad-studio'
								) }{ ' ' }
								({ errors.length })
							</h3>
							{ errors.map( ( errEntry ) => (
								<div
									key={ errEntry.item.id }
									className="apas-code-field"
								>
									<span>
										<strong>{ errEntry.item.title }</strong>
										: { errEntry.message }
									</span>
									<Button
										size="small"
										variant="secondary"
										onClick={ () =>
											retryErrorItem( errEntry )
										}
									>
										{ __(
											'Retry',
											'abdelhamed-product-ad-studio'
										) }
									</Button>
								</div>
							) ) }
						</div>
					) }
				</div>
			) }

			<div className="apas-panel" style={ { marginBlockStart: '16px' } }>
				<h2 className="apas-panel__title">
					{ __(
						'3. Sample Preview (First 6 Products)',
						'abdelhamed-product-ad-studio'
					) }
				</h2>
				{ items.length === 0 ? (
					<p className="apas-topbar__subtitle">
						{ __(
							'No products match the selected filter.',
							'abdelhamed-product-ad-studio'
						) }
					</p>
				) : (
					<div className="apas-catalog-preview-grid">
						{ items.slice( 0, 6 ).map( ( item ) => (
							<SamplePreviewTile
								key={ item.id }
								engine={ engine }
								item={ item }
								template={
									smartSaleRule &&
									item.on_sale &&
									saleTemplate
										? saleTemplate
										: activeTemplate
								}
								style={ activeStyle }
								brandKit={ brandKit }
								isRtl={ config.isRtl }
								locale={ config.locale }
							/>
						) ) }
					</div>
				) }
			</div>
		</div>
	);
}

mountScreen( <CatalogStudioApp /> );
