<?php
/**
 * REST controller for Catalog Studio bulk image uploads.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

use AbdelhamedAdStudio\Domain\CatalogStore;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes POST /apas/v1/catalog/{id} with manage_woocommerce, upload_files, and per-item edit checks.
 *
 * @since 1.0.0
 */
final class CatalogController {

	/**
	 * Register routes.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/catalog/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::CREATABLE,
				'callback'            => array( $this, 'save_item' ),
				'permission_callback' => array( $this, 'can_manage_catalog_item' ),
				'args'                => array(
					'id' => array(
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
				),
			)
		);
	}

	/**
	 * Verify manager capability, upload_files capability, and per-product edit permission.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_manage_catalog_item( \WP_REST_Request $request ) {
		if ( ! current_user_can( 'manage_woocommerce' ) || ! current_user_can( 'upload_files' ) ) {
			return false;
		}

		$item_id   = absint( $request->get_param( 'id' ) );
		$post_type = get_post_type( $item_id );

		if ( 'product' === $post_type ) {
			return current_user_can( 'edit_post', $item_id );
		}

		if ( 'product_variation' === $post_type ) {
			$parent_id = (int) wp_get_post_parent_id( $item_id );
			return $parent_id > 0 && current_user_can( 'edit_post', $parent_id );
		}

		return new \WP_Error(
			'apas_item_not_found',
			__( 'Product or variation not found.', 'abdelhamed-product-ad-studio' ),
			array( 'status' => 404 )
		);
	}

	/**
	 * Replace catalog images (1:1, 4:5, 9:16) for a product or variation.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function save_item( \WP_REST_Request $request ) {
		$raw_files = $request->get_file_params();
		$mapped    = array();
		$key_map   = array(
			'1:1'  => array( 'file_1x1', '1:1', '1x1' ),
			'4:5'  => array( 'file_4x5', '4:5', '4x5' ),
			'9:16' => array( 'file_9x16', '9:16', '9x16' ),
		);

		foreach ( $key_map as $ratio => $candidates ) {
			foreach ( $candidates as $field_name ) {
				if ( ! empty( $raw_files[ $field_name ] ) && is_array( $raw_files[ $field_name ] ) ) {
					$mapped[ $ratio ] = $raw_files[ $field_name ];
					break;
				}
			}
		}

		$result = CatalogStore::save_item(
			absint( $request->get_param( 'id' ) ),
			$mapped,
			array(
				'template_id'      => sanitize_key( (string) $request->get_param( 'template_id' ) ),
				'template_version' => absint( $request->get_param( 'template_version' ) ),
				'style'            => sanitize_key( (string) $request->get_param( 'style' ) ),
				'price_mode'       => sanitize_key( (string) $request->get_param( 'price_mode' ) ),
			)
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response( $result );
	}
}
