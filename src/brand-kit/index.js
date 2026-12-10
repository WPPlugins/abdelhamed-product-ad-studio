import {
	Button,
	Card,
	CardBody,
	CheckboxControl,
	Notice,
	SelectControl,
	Spinner,
	TextControl,
} from '@wordpress/components';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { createEngine } from '../engine';
import { DEFAULT_BRAND_KIT } from '../engine/constants';
import {
	createAuthenticatedImageLoader,
	fetchBrandKit,
	fetchProductsList,
	fetchTemplates,
	saveBrandKit,
	saveSettings,
} from '../shared/api';
import { readScreenConfig } from '../shared/config';
import { buildCopy } from '../shared/copy';
import { mountScreen } from '../shared/mountScreen';
import '../shared/admin.css';

const AR_FONT_OPTIONS = [
	{ label: 'Cairo (800 / Bold)', value: 'cairo-800' },
	{ label: 'Cairo (500 / Medium)', value: 'cairo-500' },
	{ label: 'Tajawal (800 / Bold)', value: 'tajawal-800' },
	{ label: 'Tajawal (500 / Medium)', value: 'tajawal-500' },
	{ label: 'IBM Plex Sans Arabic (700)', value: 'ibm-plex-sans-arabic-700' },
	{ label: 'IBM Plex Sans Arabic (500)', value: 'ibm-plex-sans-arabic-500' },
	{ label: 'Noto Kufi Arabic (800)', value: 'noto-kufi-arabic-800' },
	{ label: 'Noto Kufi Arabic (500)', value: 'noto-kufi-arabic-500' },
];

const EN_FONT_OPTIONS = [
	{ label: 'Inter (800 / Bold)', value: 'inter-800' },
	{ label: 'Inter (500 / Medium)', value: 'inter-500' },
	{ label: 'Playfair Display (700 / Serif)', value: 'playfair-display-700' },
];

function createDemoSampleProduct( isRtl ) {
	return {
		id: 0,
		slug: 'sample-product',
		title: isRtl
			? 'عطر عود ملكي فاخر — 100 مل'
			: 'Artisan Pour-Over Coffee Kettle',
		short_title: isRtl ? 'عطر عود ملكي فاخر' : 'Artisan Coffee Kettle',
		price: 299,
		regular_price: 420,
		on_sale: true,
		discount_percent: 29,
		discount_amount: 121,
		stock: 5,
		rating: 4.9,
		review_count: 84,
		price_format: {
			decimals: 0,
			decimal_sep: '.',
			thousand_sep: ',',
			currency_symbol: isRtl ? 'ر.س' : '$',
			currency_pos: isRtl ? 'right_space' : 'left',
		},
	};
}

function LiveTemplateCanvas( {
	engine,
	template,
	style,
	brandKit,
	isRtl,
	locale,
} ) {
	const canvasRef = useRef( null );

	useEffect( () => {
		if ( ! engine || ! template || ! canvasRef.current ) {
			return;
		}
		let cancelled = false;
		const sample = createDemoSampleProduct( isRtl );
		const copy = buildCopy( sample, brandKit, locale );

		engine
			.render( {
				template,
				style: style || {},
				ratio: '1:1',
				product: sample,
				brandKit,
				scale: 0.36,
				copy,
				isRtl,
				canvas: canvasRef.current,
			} )
			.catch( () => {
				if ( ! cancelled ) {
					// Keep canvas intact on minor preview error.
				}
			} );

		return () => {
			cancelled = true;
		};
	}, [ engine, template, style, brandKit, isRtl, locale ] );

	return <canvas ref={ canvasRef } width="388" height="388" />;
}

function BrandKitApp() {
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

	const [ kit, setKit ] = useState( DEFAULT_BRAND_KIT );
	const [ templates, setTemplates ] = useState( [] );
	const [ styles, setStyles ] = useState( [] );
	const [ products, setProducts ] = useState( [] );
	const [ selectedProductId, setSelectedProductId ] = useState( '' );
	const [ loading, setLoading ] = useState( true );
	const [ saving, setSaving ] = useState( false );
	const [ notice, setNotice ] = useState( null );
	const [ showWizard, setShowWizard ] = useState(
		Boolean( config.onboarding )
	);
	const [ wizardStep, setWizardStep ] = useState( 1 );
	const fileInputRef = useRef( null );

	useEffect( () => {
		Promise.all( [
			fetchBrandKit(),
			fetchTemplates(),
			fetchProductsList( { per_page: 12 } ),
		] )
			.then( ( [ kitRes, tplRes, prodRes ] ) => {
				setKit( kitRes );
				setTemplates( tplRes.templates || [] );
				setStyles( tplRes.styles || [] );
				const list = prodRes.items || [];
				setProducts( list );
				if ( list.length > 0 ) {
					setSelectedProductId( String( list[ 0 ].id ) );
				}
				if ( config.onboarding && ! kitRes.is_configured ) {
					setShowWizard( true );
				}
			} )
			.catch( ( err ) => {
				setNotice( {
					status: 'error',
					text:
						err.message ||
						__(
							'Could not load Brand Kit data. Refresh the page and try again.',
							'abdelhamed-product-ad-studio'
						),
				} );
			} )
			.finally( () => setLoading( false ) );
	}, [ config.onboarding ] );

	const previewTemplates = useMemo( () => {
		const hero = templates.find( ( t ) => t.id === 'price-hero' );
		const cat = templates.find( ( t ) => t.id === 'brand-frame' );
		return [ hero, cat ].filter( Boolean );
	}, [ templates ] );

	const defaultStyle = styles[ 0 ] || {};

	const updateColor = ( key, value ) => {
		setKit( ( prev ) => ( {
			...prev,
			colors: { ...prev.colors, [ key ]: value.toUpperCase() },
		} ) );
	};

	const updateFont = ( slot, value ) => {
		setKit( ( prev ) => ( {
			...prev,
			fonts: { ...prev.fonts, [ slot ]: value },
		} ) );
	};

	const updateBadge = ( key, value ) => {
		setKit( ( prev ) => ( {
			...prev,
			badges: { ...prev.badges, [ key ]: Boolean( value ) },
		} ) );
	};

	const openMediaPicker = ( fieldKey, urlKey ) => {
		if ( ! window.wp || ! window.wp.media ) {
			setNotice( {
				status: 'warning',
				text: __(
					'WordPress Media Library is unavailable on this screen.',
					'abdelhamed-product-ad-studio'
				),
			} );
			return;
		}
		const frame = window.wp.media( {
			title: __( 'Select Store Logo', 'abdelhamed-product-ad-studio' ),
			library: { type: 'image' },
			multiple: false,
		} );
		frame.on( 'select', () => {
			const attachment = frame
				.state()
				.get( 'selection' )
				.first()
				.toJSON();
			setKit( ( prev ) => ( {
				...prev,
				[ fieldKey ]: attachment.id,
				[ urlKey ]: `${ config.restBase }/image/${ attachment.id }`,
			} ) );
		} );
		frame.open();
	};

	const handleSave = async () => {
		setSaving( true );
		setNotice( null );
		try {
			const saved = await saveBrandKit( kit );
			setKit( saved );
			setNotice( {
				status: 'success',
				text: __(
					'Brand Kit saved. All templates now use your updated identity.',
					'abdelhamed-product-ad-studio'
				),
			} );
		} catch ( err ) {
			setNotice( {
				status: 'error',
				text:
					err.message ||
					__(
						'Failed to save Brand Kit. Check your permissions and try again.',
						'abdelhamed-product-ad-studio'
					),
			} );
		} finally {
			setSaving( false );
		}
	};

	const dismissWizard = async () => {
		setShowWizard( false );
		try {
			await saveSettings( { onboarding_completed: true } );
		} catch ( _err ) {
			// Non-blocking dismiss.
		}
	};

	const handleExportJson = () => {
		const blob = new window.Blob( [ JSON.stringify( kit, null, 2 ) ], {
			type: 'application/json',
		} );
		const url = URL.createObjectURL( blob );
		const a = document.createElement( 'a' );
		a.href = url;
		a.download = 'apas-brand-kit.json';
		a.click();
		URL.revokeObjectURL( url );
	};

	const handleImportJson = ( event ) => {
		const file = event.target.files && event.target.files[ 0 ];
		if ( ! file ) {
			return;
		}
		const reader = new window.FileReader();
		reader.onload = () => {
			try {
				const parsed = JSON.parse( String( reader.result || '{}' ) );
				if ( parsed.colors && parsed.fonts ) {
					setKit( ( prev ) => ( {
						...prev,
						colors: { ...prev.colors, ...parsed.colors },
						fonts: { ...prev.fonts, ...parsed.fonts },
						numerals: parsed.numerals || prev.numerals,
						cta: { ...prev.cta, ...( parsed.cta || {} ) },
						badges: { ...prev.badges, ...( parsed.badges || {} ) },
					} ) );
					setNotice( {
						status: 'info',
						text: __(
							'Brand Kit JSON imported. Click Save Brand Kit to apply.',
							'abdelhamed-product-ad-studio'
						),
					} );
				}
			} catch ( _err ) {
				setNotice( {
					status: 'error',
					text: __(
						'Invalid Brand Kit JSON file.',
						'abdelhamed-product-ad-studio'
					),
				} );
			}
		};
		reader.readAsText( file );
		event.target.value = '';
	};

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
						{ __( 'Brand Kit', 'abdelhamed-product-ad-studio' ) }
					</h1>
					<p className="apas-topbar__subtitle">
						{ __(
							'Define your store logo, colors, Arabic & English fonts, numerals, and trust badges once.',
							'abdelhamed-product-ad-studio'
						) }
					</p>
				</div>
				<div className="apas-topbar__actions">
					<Button variant="secondary" onClick={ handleExportJson }>
						{ __( 'Export JSON', 'abdelhamed-product-ad-studio' ) }
					</Button>
					<Button
						variant="secondary"
						onClick={ () =>
							fileInputRef.current && fileInputRef.current.click()
						}
					>
						{ __( 'Import JSON', 'abdelhamed-product-ad-studio' ) }
					</Button>
					<input
						ref={ fileInputRef }
						type="file"
						accept="application/json"
						style={ { display: 'none' } }
						onChange={ handleImportJson }
					/>
					<Button
						variant="primary"
						isBusy={ saving }
						disabled={ saving }
						onClick={ handleSave }
					>
						{ __(
							'Save Brand Kit',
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

			{ showWizard && (
				<Card style={ { marginBlockEnd: '16px' } }>
					<CardBody>
						<div
							className="apas-topbar__actions"
							style={ {
								justifyContent: 'space-between',
								marginBlockEnd: '12px',
							} }
						>
							<strong>
								{ __(
									'Quick Setup Wizard (3 Steps)',
									'abdelhamed-product-ad-studio'
								) }
							</strong>
							<Button
								variant="tertiary"
								onClick={ dismissWizard }
							>
								{ __(
									'Dismiss',
									'abdelhamed-product-ad-studio'
								) }
							</Button>
						</div>
						<div className="apas-wizard-steps">
							<div
								className={ `apas-wizard-step ${
									wizardStep === 1 ? 'is-active' : ''
								}` }
							>
								{ __(
									'1. Store Logo',
									'abdelhamed-product-ad-studio'
								) }
							</div>
							<div
								className={ `apas-wizard-step ${
									wizardStep === 2 ? 'is-active' : ''
								}` }
							>
								{ __(
									'2. Brand Colors',
									'abdelhamed-product-ad-studio'
								) }
							</div>
							<div
								className={ `apas-wizard-step ${
									wizardStep === 3 ? 'is-active' : ''
								}` }
							>
								{ __(
									'3. Pick First Product',
									'abdelhamed-product-ad-studio'
								) }
							</div>
						</div>

						{ wizardStep === 1 && (
							<div className="apas-topbar__actions">
								<Button
									variant="secondary"
									onClick={ () =>
										openMediaPicker( 'logo_id', 'logo_url' )
									}
								>
									{ kit.logo_id
										? __(
												'Change Logo',
												'abdelhamed-product-ad-studio'
										  )
										: __(
												'Choose Store Logo',
												'abdelhamed-product-ad-studio'
										  ) }
								</Button>
								<Button
									variant="primary"
									onClick={ () => setWizardStep( 2 ) }
								>
									{ __(
										'Next: Colors',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>
						) }

						{ wizardStep === 2 && (
							<div className="apas-topbar__actions">
								<Button
									variant="secondary"
									onClick={ () => setWizardStep( 1 ) }
								>
									{ __(
										'Back',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
								<Button
									variant="primary"
									onClick={ async () => {
										await handleSave();
										setWizardStep( 3 );
									} }
								>
									{ __(
										'Save & Pick Product',
										'abdelhamed-product-ad-studio'
									) }
								</Button>
							</div>
						) }

						{ wizardStep === 3 && (
							<div className="apas-topbar__actions">
								<SelectControl
									label={ __(
										'Choose a product to open in the Creative Editor',
										'abdelhamed-product-ad-studio'
									) }
									value={ selectedProductId }
									options={ products.map( ( p ) => ( {
										label: p.title,
										value: String( p.id ),
									} ) ) }
									onChange={ setSelectedProductId }
								/>
								{ selectedProductId && (
									<Button
										variant="primary"
										onClick={ async () => {
											await dismissWizard();
											window.location.href = `${ config.adminUrl }?page=apas-editor&product=${ selectedProductId }`;
										} }
									>
										{ __(
											'Open Creative Editor',
											'abdelhamed-product-ad-studio'
										) }
									</Button>
								) }
							</div>
						) }
					</CardBody>
				</Card>
			) }

			<div className="apas-grid-2">
				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Store Identity',
							'abdelhamed-product-ad-studio'
						) }
					</h2>

					<div
						className="apas-topbar__actions"
						style={ { marginBlockEnd: '14px' } }
					>
						<Button
							variant="secondary"
							onClick={ () =>
								openMediaPicker( 'logo_id', 'logo_url' )
							}
						>
							{ kit.logo_id
								? __(
										'Change Primary Logo',
										'abdelhamed-product-ad-studio'
								  )
								: __(
										'Upload Primary Logo',
										'abdelhamed-product-ad-studio'
								  ) }
						</Button>
						<Button
							variant="secondary"
							onClick={ () =>
								openMediaPicker(
									'logo_dark_id',
									'logo_dark_url'
								)
							}
						>
							{ kit.logo_dark_id
								? __(
										'Change Light/Dark Logo',
										'abdelhamed-product-ad-studio'
								  )
								: __(
										'Optional Dark-BG Logo',
										'abdelhamed-product-ad-studio'
								  ) }
						</Button>
					</div>

					<h3 className="apas-panel__title">
						{ __( 'Brand Colors', 'abdelhamed-product-ad-studio' ) }
					</h3>
					<div className="apas-color-grid">
						{ [
							[
								'primary',
								__( 'Primary', 'abdelhamed-product-ad-studio' ),
							],
							[
								'secondary',
								__(
									'Secondary',
									'abdelhamed-product-ad-studio'
								),
							],
							[
								'accent',
								__( 'Accent', 'abdelhamed-product-ad-studio' ),
							],
							[
								'surface',
								__( 'Surface', 'abdelhamed-product-ad-studio' ),
							],
							[
								'text',
								__( 'Text', 'abdelhamed-product-ad-studio' ),
							],
							[
								'text_on_primary',
								__(
									'Text on Primary',
									'abdelhamed-product-ad-studio'
								),
							],
						].map( ( [ key, label ] ) => (
							<label
								key={ key }
								htmlFor={ `apas-color-${ key }` }
								className="apas-color-field"
							>
								<input
									id={ `apas-color-${ key }` }
									type="color"
									aria-label={ label }
									value={ kit.colors[ key ] || '#1B1B1B' }
									onChange={ ( e ) =>
										updateColor( key, e.target.value )
									}
								/>
								<span>
									<strong>{ label }</strong>
									<br />
									<code>{ kit.colors[ key ] }</code>
								</span>
							</label>
						) ) }
					</div>

					<h3 className="apas-panel__title">
						{ __(
							'Bundled Local Fonts & Numerals',
							'abdelhamed-product-ad-studio'
						) }
					</h3>
					<div className="apas-color-grid">
						<SelectControl
							label={ __(
								'Arabic Display Font',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.fonts.ar_display }
							options={ AR_FONT_OPTIONS }
							onChange={ ( v ) => updateFont( 'ar_display', v ) }
						/>
						<SelectControl
							label={ __(
								'Arabic Body Font',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.fonts.ar_body }
							options={ AR_FONT_OPTIONS }
							onChange={ ( v ) => updateFont( 'ar_body', v ) }
						/>
						<SelectControl
							label={ __(
								'English Display Font',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.fonts.en_display }
							options={ EN_FONT_OPTIONS }
							onChange={ ( v ) => updateFont( 'en_display', v ) }
						/>
						<SelectControl
							label={ __(
								'English Body Font',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.fonts.en_body }
							options={ EN_FONT_OPTIONS }
							onChange={ ( v ) => updateFont( 'en_body', v ) }
						/>
					</div>

					<SelectControl
						label={ __(
							'Price & Discount Numerals',
							'abdelhamed-product-ad-studio'
						) }
						value={ kit.numerals }
						options={ [
							{
								label: __(
									'Latin numerals (123)',
									'abdelhamed-product-ad-studio'
								),
								value: 'latin',
							},
							{
								label: __(
									'Arabic-Indic numerals (١٢٣)',
									'abdelhamed-product-ad-studio'
								),
								value: 'arabic',
							},
						] }
						onChange={ ( v ) =>
							setKit( ( prev ) => ( { ...prev, numerals: v } ) )
						}
					/>

					<div className="apas-color-grid">
						<TextControl
							label={ __(
								'Arabic CTA Label',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.cta.ar }
							onChange={ ( v ) =>
								setKit( ( prev ) => ( {
									...prev,
									cta: { ...prev.cta, ar: v },
								} ) )
							}
						/>
						<TextControl
							label={ __(
								'English CTA Label',
								'abdelhamed-product-ad-studio'
							) }
							value={ kit.cta.en }
							onChange={ ( v ) =>
								setKit( ( prev ) => ( {
									...prev,
									cta: { ...prev.cta, en: v },
								} ) )
							}
						/>
					</div>

					<h3 className="apas-panel__title">
						{ __(
							'Store Trust Badges',
							'abdelhamed-product-ad-studio'
						) }
					</h3>
					<CheckboxControl
						label={ __(
							'Cash on delivery (COD)',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( kit.badges.cod ) }
						onChange={ ( v ) => updateBadge( 'cod', v ) }
					/>
					<CheckboxControl
						label={ __(
							'Free shipping',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( kit.badges.free_shipping ) }
						onChange={ ( v ) => updateBadge( 'free_shipping', v ) }
					/>
					<CheckboxControl
						label={ __(
							'Easy returns',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( kit.badges.returns ) }
						onChange={ ( v ) => updateBadge( 'returns', v ) }
					/>
					<CheckboxControl
						label={ __(
							'Original warranty',
							'abdelhamed-product-ad-studio'
						) }
						checked={ Boolean( kit.badges.warranty ) }
						onChange={ ( v ) => updateBadge( 'warranty', v ) }
					/>
				</div>

				<div className="apas-panel">
					<h2 className="apas-panel__title">
						{ __(
							'Live Brand Preview',
							'abdelhamed-product-ad-studio'
						) }
					</h2>
					<p
						className="apas-topbar__subtitle"
						style={ { marginBlockEnd: '12px' } }
					>
						{ __(
							'Rendered 100% locally in your browser using your bundled fonts and colors.',
							'abdelhamed-product-ad-studio'
						) }
					</p>
					<div className="apas-preview-pair">
						{ previewTemplates.map( ( tpl ) => (
							<div key={ tpl.id }>
								<LiveTemplateCanvas
									engine={ engine }
									template={ tpl }
									style={ defaultStyle }
									brandKit={ kit }
									isRtl={ config.isRtl }
									locale={ config.locale }
								/>
								<p className="apas-template-card__label">
									{ config.isRtl ? tpl.name.ar : tpl.name.en }
								</p>
							</div>
						) ) }
					</div>
				</div>
			</div>
		</div>
	);
}

mountScreen( <BrandKitApp /> );
