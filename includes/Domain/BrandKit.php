<?php
/**
 * Store Brand Kit management and theme.json / Site Logo prefill.
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads, validates, and persists the store's Brand Kit option.
 *
 * @since 1.0.0
 */
final class BrandKit {

	/**
	 * Allowed bundled font keys matching assets/fonts/manifest.json.
	 *
	 * @var array<string, string>
	 */
	const ALLOWED_FONTS = array(
		'cairo-500'                => 'ar',
		'cairo-800'                => 'ar',
		'tajawal-500'              => 'ar',
		'tajawal-800'              => 'ar',
		'ibm-plex-sans-arabic-500' => 'ar',
		'ibm-plex-sans-arabic-700' => 'ar',
		'noto-kufi-arabic-500'     => 'ar',
		'noto-kufi-arabic-800'     => 'ar',
		'inter-500'                => 'en',
		'inter-800'                => 'en',
		'playfair-display-700'     => 'en',
	);

	/**
	 * Return factory defaults, optionally prefilled from Site Logo and theme.json.
	 *
	 * @since 1.0.0
	 * @param bool $prefill_from_theme Whether to inspect Site Logo and block theme palette.
	 * @return array<string, mixed>
	 */
	public static function defaults( $prefill_from_theme = true ) {
		$defaults = array(
			'version'      => 1,
			'logo_id'      => 0,
			'logo_dark_id' => 0,
			'colors'       => array(
				'primary'         => '#E4572E',
				'secondary'       => '#17BEBB',
				'accent'          => '#FFC914',
				'surface'         => '#FFFFFF',
				'text'            => '#1B1B1B',
				'text_on_primary' => '#FFFFFF',
			),
			'fonts'        => array(
				'ar_display' => 'cairo-800',
				'ar_body'    => 'cairo-500',
				'en_display' => 'inter-800',
				'en_body'    => 'inter-500',
			),
			'numerals'     => 'latin',
			'cta'          => array(
				'ar' => 'اطلب الآن',
				'en' => 'Shop now',
			),
			'badges'       => array(
				'cod'           => true,
				'free_shipping' => false,
				'returns'       => false,
				'warranty'      => false,
			),
		);

		if ( ! $prefill_from_theme ) {
			return $defaults;
		}

		$custom_logo = (int) get_theme_mod( 'custom_logo', 0 );
		if ( $custom_logo > 0 && wp_attachment_is_image( $custom_logo ) ) {
			$defaults['logo_id'] = $custom_logo;
		}

		if ( function_exists( 'wp_get_global_settings' ) ) {
			$palette = wp_get_global_settings( array( 'color', 'palette', 'theme' ) );
			if ( is_array( $palette ) && ! empty( $palette ) ) {
				$hex_colors = array();
				foreach ( $palette as $entry ) {
					if ( is_array( $entry ) && ! empty( $entry['color'] ) ) {
						$hex = sanitize_hex_color( (string) $entry['color'] );
						if ( $hex ) {
							$hex_colors[] = strtoupper( $hex );
						}
					}
				}
				if ( isset( $hex_colors[0] ) && '#FFFFFF' !== $hex_colors[0] && '#000000' !== $hex_colors[0] ) {
					$defaults['colors']['primary'] = $hex_colors[0];
				}
				if ( isset( $hex_colors[1] ) && '#FFFFFF' !== $hex_colors[1] && '#000000' !== $hex_colors[1] ) {
					$defaults['colors']['secondary'] = $hex_colors[1];
				}
			}
		}

		return $defaults;
	}

	/**
	 * Retrieve the hydrated Brand Kit for API and rendering use.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function get() {
		$saved = get_option( APAS_OPTION_BRAND_KIT, false );
		$base  = self::defaults( false === $saved );

		if ( is_array( $saved ) ) {
			$kit           = wp_parse_args( $saved, $base );
			$kit['colors'] = wp_parse_args( isset( $saved['colors'] ) ? (array) $saved['colors'] : array(), $base['colors'] );
			$kit['fonts']  = wp_parse_args( isset( $saved['fonts'] ) ? (array) $saved['fonts'] : array(), $base['fonts'] );
			$kit['cta']    = wp_parse_args( isset( $saved['cta'] ) ? (array) $saved['cta'] : array(), $base['cta'] );
			$kit['badges'] = wp_parse_args( isset( $saved['badges'] ) ? (array) $saved['badges'] : array(), $base['badges'] );
		} else {
			$kit = $base;
		}

		$kit['logo_id']       = (int) $kit['logo_id'];
		$kit['logo_dark_id']  = (int) $kit['logo_dark_id'];
		$kit['logo_url']      = $kit['logo_id'] > 0 ? self::proxy_url_for_attachment( $kit['logo_id'] ) : '';
		$kit['logo_dark_url'] = $kit['logo_dark_id'] > 0 ? self::proxy_url_for_attachment( $kit['logo_dark_id'] ) : '';
		$kit['site_name']     = html_entity_decode( (string) get_bloginfo( 'name' ), ENT_QUOTES, 'UTF-8' );
		$kit['is_configured'] = false !== $saved;

		return $kit;
	}

	/**
	 * Validate, sanitize, and save Brand Kit data, incrementing `version`.
	 *
	 * @since 1.0.0
	 * @param array<string, mixed> $input Raw Brand Kit fields.
	 * @return array<string, mixed> Saved hydrated Brand Kit.
	 */
	public static function save( array $input ) {
		$current = get_option( APAS_OPTION_BRAND_KIT, false );
		$base    = self::defaults( false );
		$version = is_array( $current ) && isset( $current['version'] ) ? (int) $current['version'] + 1 : 1;

		$logo_id      = isset( $input['logo_id'] ) ? absint( $input['logo_id'] ) : 0;
		$logo_dark_id = isset( $input['logo_dark_id'] ) ? absint( $input['logo_dark_id'] ) : 0;

		if ( $logo_id > 0 && ! wp_attachment_is_image( $logo_id ) ) {
			$logo_id = 0;
		}
		if ( $logo_dark_id > 0 && ! wp_attachment_is_image( $logo_dark_id ) ) {
			$logo_dark_id = 0;
		}

		$colors     = array();
		$raw_colors = isset( $input['colors'] ) && is_array( $input['colors'] ) ? $input['colors'] : array();
		foreach ( $base['colors'] as $key => $fallback ) {
			$candidate      = isset( $raw_colors[ $key ] ) ? sanitize_hex_color( (string) $raw_colors[ $key ] ) : '';
			$colors[ $key ] = $candidate ? strtoupper( $candidate ) : $fallback;
		}

		$fonts     = array();
		$raw_fonts = isset( $input['fonts'] ) && is_array( $input['fonts'] ) ? $input['fonts'] : array();
		foreach ( $base['fonts'] as $slot => $fallback ) {
			$candidate = isset( $raw_fonts[ $slot ] ) ? sanitize_key( (string) $raw_fonts[ $slot ] ) : '';
			if ( isset( self::ALLOWED_FONTS[ $candidate ] ) ) {
				$fonts[ $slot ] = $candidate;
			} else {
				$fonts[ $slot ] = $fallback;
			}
		}

		$numerals = isset( $input['numerals'] ) && 'arabic' === $input['numerals'] ? 'arabic' : 'latin';

		$raw_cta = isset( $input['cta'] ) && is_array( $input['cta'] ) ? $input['cta'] : array();
		$cta     = array(
			'ar' => isset( $raw_cta['ar'] ) && '' !== trim( (string) $raw_cta['ar'] )
				? sanitize_text_field( (string) $raw_cta['ar'] )
				: $base['cta']['ar'],
			'en' => isset( $raw_cta['en'] ) && '' !== trim( (string) $raw_cta['en'] )
				? sanitize_text_field( (string) $raw_cta['en'] )
				: $base['cta']['en'],
		);

		$raw_badges = isset( $input['badges'] ) && is_array( $input['badges'] ) ? $input['badges'] : array();
		$badges     = array();
		foreach ( array_keys( $base['badges'] ) as $badge_key ) {
			$badges[ $badge_key ] = ! empty( $raw_badges[ $badge_key ] );
		}

		$stored = array(
			'version'      => $version,
			'logo_id'      => $logo_id,
			'logo_dark_id' => $logo_dark_id,
			'colors'       => $colors,
			'fonts'        => $fonts,
			'numerals'     => $numerals,
			'cta'          => $cta,
			'badges'       => $badges,
		);

		if ( false === $current ) {
			add_option( APAS_OPTION_BRAND_KIT, $stored, '', false );
		} else {
			update_option( APAS_OPTION_BRAND_KIT, $stored, false );
		}

		delete_transient( 'apas_stale_catalog_count' );

		return self::get();
	}

	/**
	 * Build same-origin REST proxy URL for an attachment ID.
	 *
	 * @since 1.0.0
	 * @param int $attachment_id Attachment ID.
	 * @return string
	 */
	public static function proxy_url_for_attachment( $attachment_id ) {
		return rest_url( APAS_REST_NAMESPACE . '/image/' . absint( $attachment_id ) );
	}
}
