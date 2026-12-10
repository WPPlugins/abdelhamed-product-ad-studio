<?php
/**
 * REST controller for Brand Kit and plugin Settings.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

use AbdelhamedAdStudio\Compat\MetaForWooCommerce;
use AbdelhamedAdStudio\Domain\BrandKit;
use AbdelhamedAdStudio\Feed\FeedBuilder;
use AbdelhamedAdStudio\Plugin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes /brand-kit and /settings REST endpoints.
 *
 * @since 1.0.0
 */
final class BrandKitController {

	/**
	 * Register routes.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/brand-kit',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_brand_kit' ),
					'permission_callback' => array( $this, 'can_read_brand_kit' ),
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_brand_kit' ),
					'permission_callback' => array( $this, 'can_manage_woocommerce' ),
				),
			)
		);

		register_rest_route(
			APAS_REST_NAMESPACE,
			'/settings',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_settings' ),
					'permission_callback' => array( $this, 'can_manage_woocommerce' ),
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'save_settings' ),
					'permission_callback' => array( $this, 'can_manage_woocommerce' ),
				),
			)
		);
	}

	/**
	 * Shop managers and product editors can read Brand Kit for rendering.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public function can_read_brand_kit() {
		return current_user_can( 'edit_products' ) || current_user_can( 'manage_woocommerce' );
	}

	/**
	 * Only store managers can modify Brand Kit or Settings.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public function can_manage_woocommerce() {
		return current_user_can( 'manage_woocommerce' );
	}

	/**
	 * Return Brand Kit payload.
	 *
	 * @since 1.0.0
	 * @return \WP_REST_Response
	 */
	public function get_brand_kit() {
		return rest_ensure_response( BrandKit::get() );
	}

	/**
	 * Validate and persist Brand Kit payload.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public function save_brand_kit( \WP_REST_Request $request ) {
		$params = $request->get_json_params();
		if ( ! is_array( $params ) ) {
			$params = $request->get_params();
		}

		return rest_ensure_response( BrandKit::save( (array) $params ) );
	}

	/**
	 * Return plugin settings with hydrated feed URLs and integration status.
	 *
	 * @since 1.0.0
	 * @return \WP_REST_Response
	 */
	public function get_settings() {
		return rest_ensure_response( $this->hydrated_settings() );
	}

	/**
	 * Validate and update plugin settings.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public function save_settings( \WP_REST_Request $request ) {
		$params   = $request->get_json_params();
		$params   = is_array( $params ) ? $params : $request->get_params();
		$existing = wp_parse_args( (array) get_option( APAS_OPTION_SETTINGS, array() ), Plugin::default_settings() );

		$feed_key = (string) $existing['feed_key'];
		if ( ! empty( $params['regenerate_feed_key'] ) || strlen( $feed_key ) < 16 ) {
			$feed_key = wp_generate_password( 32, false, false );
		}

		$price_mode = isset( $params['catalog_price_mode'] ) && in_array( $params['catalog_price_mode'], array( 'meta_overlay', 'baked', 'none' ), true )
			? (string) $params['catalog_price_mode']
			: (string) $existing['catalog_price_mode'];

		$id_format = isset( $params['feed_id_format'] ) && in_array( $params['feed_id_format'], array( 'sku_or_wc_post', 'wc_post_id', 'numeric_id' ), true )
			? (string) $params['feed_id_format']
			: ( isset( $existing['feed_id_format'] ) ? (string) $existing['feed_id_format'] : 'sku_or_wc_post' );

		$quality = isset( $params['jpeg_quality'] ) ? (float) $params['jpeg_quality'] : (float) $existing['jpeg_quality'];
		$quality = max( 0.6, min( 1.0, round( $quality, 2 ) ) );

		$updated = array(
			'keep_files_on_uninstall' => array_key_exists( 'keep_files_on_uninstall', $params )
				? (bool) $params['keep_files_on_uninstall']
				: (bool) $existing['keep_files_on_uninstall'],
			'feed_key'                => $feed_key,
			'feed_enabled'            => array_key_exists( 'feed_enabled', $params )
				? (bool) $params['feed_enabled']
				: (bool) $existing['feed_enabled'],
			'feed_id_format'          => $id_format,
			'feed_multi_ratio_tags'   => array_key_exists( 'feed_multi_ratio_tags', $params )
				? (bool) $params['feed_multi_ratio_tags']
				: ( isset( $existing['feed_multi_ratio_tags'] ) ? (bool) $existing['feed_multi_ratio_tags'] : true ),
			'catalog_price_mode'      => $price_mode,
			'jpeg_quality'            => $quality,
			'meta_for_wc_sync'        => array_key_exists( 'meta_for_wc_sync', $params )
				? (bool) $params['meta_for_wc_sync']
				: ! empty( $existing['meta_for_wc_sync'] ),
			'onboarding_completed'    => array_key_exists( 'onboarding_completed', $params )
				? (bool) $params['onboarding_completed']
				: ! empty( $existing['onboarding_completed'] ),
		);

		update_option( APAS_OPTION_SETTINGS, $updated, false );

		if ( ! empty( $params['rebuild_feed_now'] ) && $updated['feed_enabled'] ) {
			FeedBuilder::rebuild_all();
		} elseif ( $updated['feed_enabled'] && ! wp_next_scheduled( 'apas_rebuild_meta_feed' ) ) {
			wp_schedule_event( time() + 60, 'daily', 'apas_rebuild_meta_feed' );
		} elseif ( ! $updated['feed_enabled'] ) {
			wp_clear_scheduled_hook( 'apas_rebuild_meta_feed' );
		}

		return rest_ensure_response( $this->hydrated_settings() );
	}

	/**
	 * Hydrate settings with computed feed URLs and status metadata.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	private function hydrated_settings() {
		$settings = wp_parse_args( (array) get_option( APAS_OPTION_SETTINGS, array() ), Plugin::default_settings() );
		$key      = rawurlencode( (string) $settings['feed_key'] );
		$status   = FeedBuilder::get_status();

		$settings['feed_csv_url']          = rest_url( APAS_REST_NAMESPACE . '/feed/meta.csv' ) . '?key=' . $key;
		$settings['feed_xml_url']          = rest_url( APAS_REST_NAMESPACE . '/feed/meta.xml' ) . '?key=' . $key;
		$settings['feed_status']           = $status;
		$settings['meta_for_wc_available'] = MetaForWooCommerce::is_plugin_active();
		$settings['custom_field_keys']     = array(
			'1:1'  => '_apas_catalog_image_1x1',
			'4:5'  => '_apas_catalog_image_4x5',
			'9:16' => '_apas_catalog_image_9x16',
		);

		return $settings;
	}
}
