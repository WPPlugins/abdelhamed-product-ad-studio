<?php
/**
 * Same-origin image proxy REST controller preventing Canvas2D tainting.
 *
 * @package AbdelhamedAdStudio\Rest
 */

namespace AbdelhamedAdStudio\Rest;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Streams local image attachments directly via rest_pre_serve_request using WP_Filesystem.
 *
 * @since 1.0.0
 */
final class ImageController {

	/**
	 * Register routes and binary response filter.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_routes() {
		register_rest_route(
			APAS_REST_NAMESPACE,
			'/image/(?P<id>\d+)',
			array(
				'methods'             => \WP_REST_Server::READABLE,
				'callback'            => array( $this, 'get_image' ),
				'permission_callback' => array( $this, 'can_read_image' ),
				'args'                => array(
					'id'   => array(
						'required'          => true,
						'sanitize_callback' => 'absint',
					),
					'size' => array(
						'required'          => false,
						'default'           => 'full',
						'sanitize_callback' => 'sanitize_key',
					),
				),
			)
		);

		add_filter( 'rest_pre_serve_request', array( $this, 'serve_binary_image' ), 10, 4 );
	}

	/**
	 * Verify product-editing capability and per-attachment read permission.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return bool|\WP_Error
	 */
	public function can_read_image( \WP_REST_Request $request ) {
		if ( ! current_user_can( 'edit_products' ) ) {
			return false;
		}

		$attachment_id = absint( $request->get_param( 'id' ) );
		if ( $attachment_id <= 0 || ! wp_attachment_is_image( $attachment_id ) ) {
			return new \WP_Error(
				'apas_invalid_image_attachment',
				__( 'Attachment is not an image.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$parent_id = (int) wp_get_post_parent_id( $attachment_id );
		if ( $parent_id > 0 ) {
			return current_user_can( 'edit_post', $parent_id ) || current_user_can( 'read_post', $parent_id );
		}

		return current_user_can( 'read_post', $attachment_id ) || current_user_can( 'upload_files' );
	}

	/**
	 * Validate attachment and prepare binary payload for rest_pre_serve_request.
	 *
	 * @since 1.0.0
	 * @param \WP_REST_Request $request REST request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function get_image( \WP_REST_Request $request ) {
		$attachment_id = absint( $request->get_param( 'id' ) );
		$size          = (string) $request->get_param( 'size' );

		if ( ! wp_attachment_is_image( $attachment_id ) ) {
			return new \WP_Error(
				'apas_invalid_image_attachment',
				__( 'Attachment is not an image.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$file_path = $this->resolve_attachment_file( $attachment_id, $size );
		if ( ! $file_path || ! is_readable( $file_path ) ) {
			return new \WP_Error(
				'apas_image_file_missing',
				__( 'Image file could not be read from disk.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$mime = wp_check_filetype( $file_path );
		$type = ! empty( $mime['type'] ) ? (string) $mime['type'] : (string) get_post_mime_type( $attachment_id );
		if ( 0 !== strpos( $type, 'image/' ) ) {
			return new \WP_Error(
				'apas_non_image_mime',
				__( 'Only image attachments can be served through the proxy.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 403 )
			);
		}

		return new \WP_REST_Response(
			array(
				'__apas_binary_file' => $file_path,
				'__apas_mime'        => $type,
			),
			200
		);
	}

	/**
	 * Intercept our image response and stream raw bytes without JSON encoding.
	 *
	 * @since 1.0.0
	 * @param bool              $served  Whether request has already been served.
	 * @param \WP_HTTP_Response $result  Result to send to the client.
	 * @param \WP_REST_Request  $request Request used to generate the response.
	 * @param \WP_REST_Server   $server  Server instance.
	 * @return bool
	 */
	public function serve_binary_image( $served, $result, $request, $server ) {
		if ( $served || ! $result instanceof \WP_HTTP_Response ) {
			return $served;
		}

		$data = $result->get_data();
		if ( ! is_array( $data ) || empty( $data['__apas_binary_file'] ) || empty( $data['__apas_mime'] ) ) {
			return $served;
		}

		$file_path = (string) $data['__apas_binary_file'];
		$mime      = (string) $data['__apas_mime'];

		global $wp_filesystem;
		if ( ! $wp_filesystem ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			WP_Filesystem();
		}

		$bytes = $wp_filesystem ? $wp_filesystem->get_contents( $file_path ) : false;
		if ( false === $bytes ) {
			return $served;
		}

		$server->send_header( 'Content-Type', $mime );
		$server->send_header( 'Content-Length', (string) strlen( $bytes ) );
		$server->send_header( 'Cache-Control', 'private, max-age=3600' );
		$server->send_header( 'X-Content-Type-Options', 'nosniff' );

		// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Raw verified image bytes streamed with matching image/* Content-Type.
		echo $bytes;

		return true;
	}

	/**
	 * Resolve disk path for a registered image size (falling back to original file).
	 *
	 * @since 1.0.0
	 * @param int    $attachment_id Attachment ID.
	 * @param string $size          Requested registered size name.
	 * @return string|false
	 */
	private function resolve_attachment_file( $attachment_id, $size ) {
		$original = get_attached_file( $attachment_id );
		if ( ! $original ) {
			return false;
		}

		if ( 'full' === $size || '' === $size ) {
			return $original;
		}

		$meta = wp_get_attachment_metadata( $attachment_id );
		if ( is_array( $meta ) && ! empty( $meta['sizes'][ $size ]['file'] ) ) {
			$candidate = trailingslashit( dirname( $original ) ) . $meta['sizes'][ $size ]['file'];
			if ( is_readable( $candidate ) ) {
				return $candidate;
			}
		}

		return $original;
	}
}
