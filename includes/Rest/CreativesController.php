<?php
/**
 * REST controller for saving, listing, and deleting generated social creatives.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

use AbdelhamedAdStudio\Domain\CreativeStore;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes POST /creatives, GET /creatives, and DELETE /creatives/{id}
 * with strict per-product, upload_files, and per-attachment authorization.
 *
 * @since 1.0.0
 */
final class CreativesController {

	/**
	 * Register routes.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/creatives',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_items' ),
					'permission_callback' => array( $this, 'can_list_creatives' ),
					'args'                => array(
						'product_id' => array(
							'required'          => true,
							'sanitize_callback' => 'absint',
						),
					),
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'create_item' ),
					'permission_callback' => array( $this, 'can_create_creative' ),
					'args'                => array(
						'product_id'   => array(
							'required'          => true,
							'sanitize_callback' => 'absint',
						),
						'variation_id' => array(
							'required'          => false,
							'default'           => 0,
							'sanitize_callback' => 'absint',
						),
					),
				),
			)
		);

		register_rest_route(
			APAS_REST_NAMESPACE,
			'/creatives/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'delete_item' ),
				'permission_callback' => array( $this, 'can_delete_creative' ),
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
	 * Verify the user can edit the requested WooCommerce product before listing creatives.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_list_creatives( \WP_REST_Request $request ) {
		$product_id = absint( $request->get_param( 'product_id' ) );
		if ( $product_id <= 0 || 'product' !== get_post_type( $product_id ) ) {
			return new \WP_Error(
				'apas_invalid_product',
				__( 'A valid WooCommerce product ID is required.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		return current_user_can( 'edit_post', $product_id );
	}

	/**
	 * Verify upload_files capability and per-product edit permission before creating an attachment.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_create_creative( \WP_REST_Request $request ) {
		if ( ! current_user_can( 'upload_files' ) ) {
			return false;
		}

		$product_id = absint( $request->get_param( 'product_id' ) );
		if ( $product_id <= 0 || 'product' !== get_post_type( $product_id ) ) {
			return new \WP_Error(
				'apas_invalid_product_parent',
				__( 'A valid WooCommerce product ID is required to attach a creative.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( ! current_user_can( 'edit_post', $product_id ) ) {
			return false;
		}

		$variation_id = absint( $request->get_param( 'variation_id' ) );
		if ( $variation_id > 0 ) {
			if ( 'product_variation' !== get_post_type( $variation_id ) || (int) wp_get_post_parent_id( $variation_id ) !== $product_id ) {
				return new \WP_Error(
					'apas_invalid_variation',
					__( 'Variation does not belong to the requested product.', 'abdelhamed-product-ad-studio' ),
					array( 'status' => 400 )
				);
			}
		}

		return true;
	}

	/**
	 * Verify per-attachment deletion capability and protect manager-created catalog assets.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_delete_creative( \WP_REST_Request $request ) {
		$attachment_id = absint( $request->get_param( 'id' ) );
		if ( $attachment_id <= 0 || 'attachment' !== get_post_type( $attachment_id ) ) {
			return new \WP_Error(
				'apas_not_a_creative',
				__( 'Attachment is not an Ad Studio generated creative.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$meta = get_post_meta( $attachment_id, CreativeStore::META_KEY, true );
		if ( ! is_array( $meta ) ) {
			return new \WP_Error(
				'apas_not_a_creative',
				__( 'Attachment is not an Ad Studio generated creative.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		if ( ! current_user_can( 'delete_post', $attachment_id ) ) {
			return false;
		}

		// Protect manager-generated catalog images from non-manager product editors.
		if ( isset( $meta['kind'] ) && 'catalog' === $meta['kind'] && ! current_user_can( 'manage_woocommerce' ) ) {
			return false;
		}

		$product_id = isset( $meta['product_id'] ) ? absint( $meta['product_id'] ) : 0;
		if ( $product_id > 0 && 'product' === get_post_type( $product_id ) && ! current_user_can( 'edit_post', $product_id ) ) {
			return false;
		}

		return true;
	}

	/**
	 * Return saved creative history for a product.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response
	 */
	public function get_items( \WP_REST_Request $request ) {
		$product_id = absint( $request->get_param( 'product_id' ) );
		return rest_ensure_response(
			array(
				'items' => CreativeStore::list_for_product( $product_id, 50 ),
			)
		);
	}

	/**
	 * Save an uploaded creative PNG/JPEG into Media Library with _apas_creative meta.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create_item( \WP_REST_Request $request ) {
		$files = $request->get_file_params();
		if ( empty( $files['file'] ) || ! is_array( $files['file'] ) ) {
			return new \WP_Error(
				'apas_missing_upload',
				__( 'No image file provided in the "file" field.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$result = CreativeStore::save_upload(
			$files['file'],
			array(
				'product_id'       => absint( $request->get_param( 'product_id' ) ),
				'variation_id'     => absint( $request->get_param( 'variation_id' ) ),
				'template_id'      => sanitize_key( (string) $request->get_param( 'template_id' ) ),
				'template_version' => absint( $request->get_param( 'template_version' ) ),
				'style'            => sanitize_key( (string) $request->get_param( 'style' ) ),
				'ratio'            => sanitize_text_field( (string) $request->get_param( 'ratio' ) ),
				'kind'             => 'social',
				'price_mode'       => sanitize_key( (string) $request->get_param( 'price_mode' ) ),
				'source_hash'      => sanitize_text_field( (string) $request->get_param( 'source_hash' ) ),
			)
		);

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return new \WP_REST_Response( $result, 201 );
	}

	/**
	 * Delete an Ad Studio generated creative attachment.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function delete_item( \WP_REST_Request $request ) {
		$deleted = CreativeStore::delete( absint( $request->get_param( 'id' ) ) );
		if ( is_wp_error( $deleted ) ) {
			return $deleted;
		}

		return rest_ensure_response( array( 'deleted' => true ) );
	}
}
