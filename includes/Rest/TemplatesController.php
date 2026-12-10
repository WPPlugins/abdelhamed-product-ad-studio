<?php
/**
 * REST controller for bundled styles/templates and user-saved custom templates.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

use AbdelhamedAdStudio\Domain\TemplateRepository;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Exposes GET /templates, POST /templates, and DELETE /templates/{id}
 * with per-template ownership and deletion capability checks.
 *
 * @since 1.0.0
 */
final class TemplatesController {

	/**
	 * Register routes.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/templates',
			array(
				array(
					'methods'             => \WP_REST_Server::READABLE,
					'callback'            => array( $this, 'get_items' ),
					'permission_callback' => array( $this, 'can_edit_products' ),
				),
				array(
					'methods'             => \WP_REST_Server::CREATABLE,
					'callback'            => array( $this, 'create_item' ),
					'permission_callback' => array( $this, 'can_edit_products' ),
				),
			)
		);

		register_rest_route(
			APAS_REST_NAMESPACE,
			'/templates/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::DELETABLE,
				'callback'            => array( $this, 'delete_item' ),
				'permission_callback' => array( $this, 'can_delete_template' ),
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
	 * Permission callback for listing and creating custom templates.
	 *
	 * @since 1.0.0
	 * @return bool
	 */
	public function can_edit_products() {
		return current_user_can( 'edit_products' );
	}

	/**
	 * Verify per-template deletion permissions (store manager or template author with delete_post cap).
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_delete_template( \WP_REST_Request $request ) {
		$post_id = absint( $request->get_param( 'id' ) );
		$post    = get_post( $post_id );

		if ( ! $post || TemplateRepository::CPT_SLUG !== $post->post_type ) {
			return new \WP_Error(
				'apas_template_not_found',
				__( 'Custom template not found.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		if ( current_user_can( 'manage_woocommerce' ) && current_user_can( 'delete_post', $post_id ) ) {
			return true;
		}

		return current_user_can( 'edit_products' )
			&& get_current_user_id() === (int) $post->post_author
			&& current_user_can( 'delete_post', $post_id );
	}

	/**
	 * Return all styles and bundled + custom templates.
	 *
	 * @since 1.0.0
	 * @return \WP_REST_Response
	 */
	public function get_items() {
		return rest_ensure_response( TemplateRepository::get_all() );
	}

	/**
	 * Save a custom user template after server-side schema validation.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function create_item( \WP_REST_Request $request ) {
		$payload = $request->get_json_params();
		if ( ! is_array( $payload ) ) {
			return new \WP_Error(
				'apas_invalid_json',
				__( 'Request body must be a valid template JSON object.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$saved = TemplateRepository::save_custom( $payload );
		if ( is_wp_error( $saved ) ) {
			return $saved;
		}

		return new \WP_REST_Response( $saved, 201 );
	}

	/**
	 * Delete a user custom template post.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function delete_item( \WP_REST_Request $request ) {
		$deleted = TemplateRepository::delete_custom( absint( $request->get_param( 'id' ) ) );
		if ( is_wp_error( $deleted ) ) {
			return $deleted;
		}

		return rest_ensure_response( array( 'deleted' => true ) );
	}
}
