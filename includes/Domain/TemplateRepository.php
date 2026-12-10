<?php
/**
 * Bundled and custom template storage and server-side validation.
 *
 * @package AbdelhamedAdStudio\Domain
 */

namespace AbdelhamedAdStudio\Domain;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Loads bundled styles & JSON templates and manages user-saved CPT templates.
 *
 * @since 1.0.0
 */
final class TemplateRepository {

	/**
	 * Custom post type slug for user-saved templates.
	 *
	 * @var string
	 */
	const CPT_SLUG = 'apas_template';

	/**
	 * Maximum JSON payload size in bytes for custom templates (200 KB).
	 *
	 * @var int
	 */
	const MAX_JSON_BYTES = 204800;

	/**
	 * Register the non-public custom post type for user templates.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function register_post_type() {
		register_post_type(
			self::CPT_SLUG,
			array(
				'label'               => __( 'Ad Studio Templates', 'abdelhamed-product-ad-studio' ),
				'public'              => false,
				'publicly_queryable'  => false,
				'show_ui'             => false,
				'show_in_menu'        => false,
				'exclude_from_search' => true,
				'rewrite'             => false,
				'query_var'           => false,
				'supports'            => array( 'title', 'editor', 'author' ),
				'capability_type'     => 'post',
				'map_meta_cap'        => true,
			)
		);
	}

	/**
	 * Return all bundled styles, bundled templates, and user-saved custom templates.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function get_all() {
		$styles  = self::read_json_directory( APAS_PLUGIN_DIR . 'assets/templates/styles' );
		$social  = self::read_json_directory( APAS_PLUGIN_DIR . 'assets/templates/social' );
		$catalog = self::read_json_directory( APAS_PLUGIN_DIR . 'assets/templates/catalog' );
		$custom  = self::get_custom_templates();

		$templates = array();
		foreach ( array_merge( $social, $catalog ) as $tpl ) {
			$tpl['is_custom'] = false;
			$templates[]      = $tpl;
		}
		foreach ( $custom as $tpl ) {
			$tpl['is_custom'] = true;
			$templates[]      = $tpl;
		}

		return array(
			'styles'    => $styles,
			'templates' => $templates,
		);
	}

	/**
	 * Find a single template by its string ID.
	 *
	 * @since 1.0.0
	 * @param string $template_id Template slug ID.
	 * @return array<string, mixed>|null
	 */
	public static function find( $template_id ) {
		$all = self::get_all();
		foreach ( $all['templates'] as $tpl ) {
			if ( isset( $tpl['id'] ) && $tpl['id'] === $template_id ) {
				return $tpl;
			}
		}

		return null;
	}

	/**
	 * Validate a template structure server-side per SPEC.md §6 and §8.
	 *
	 * @since 1.0.0
	 * @param array<string, mixed> $template Candidate template array.
	 * @return true|\WP_Error
	 */
	public static function validate( array $template ) {
		$encoded = wp_json_encode( $template );
		if ( ! is_string( $encoded ) || strlen( $encoded ) > self::MAX_JSON_BYTES ) {
			return new \WP_Error(
				'apas_template_too_large',
				__( 'Template JSON exceeds the 200 KB size limit.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( ! isset( $template['schema'] ) || 1 !== (int) $template['schema'] ) {
			return new \WP_Error(
				'apas_invalid_schema',
				__( 'Template schema must equal 1.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$id = isset( $template['id'] ) ? (string) $template['id'] : '';
		if ( ! preg_match( '/^[a-z0-9][a-z0-9-]{1,62}$/', $id ) ) {
			return new \WP_Error(
				'apas_invalid_id',
				__( 'Template ID must contain lowercase letters, numbers, and hyphens only.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$kind = isset( $template['kind'] ) ? (string) $template['kind'] : '';
		if ( ! in_array( $kind, array( 'social', 'catalog' ), true ) ) {
			return new \WP_Error(
				'apas_invalid_kind',
				__( 'Template kind must be social or catalog.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( empty( $template['name']['en'] ) || empty( $template['name']['ar'] ) ) {
			return new \WP_Error(
				'apas_invalid_name',
				__( 'Template name requires both Arabic and English labels.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( empty( $template['layers'] ) || ! is_array( $template['layers'] ) ) {
			return new \WP_Error(
				'apas_invalid_layers',
				__( 'Template must define at least one layer.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		$price_mode = isset( $template['price_mode'] ) ? (string) $template['price_mode'] : 'baked';
		if ( ! in_array( $price_mode, array( 'baked', 'meta_overlay', 'none' ), true ) ) {
			return new \WP_Error(
				'apas_invalid_price_mode',
				__( 'Invalid template price_mode.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 400 )
			);
		}

		if ( 'catalog' === $kind && 'meta_overlay' === $price_mode ) {
			if ( empty( $template['meta_overlay_area'] ) || ! is_array( $template['meta_overlay_area'] ) ) {
				return new \WP_Error(
					'apas_missing_overlay_area',
					__( 'Catalog meta_overlay templates must define meta_overlay_area.', 'abdelhamed-product-ad-studio' ),
					array( 'status' => 400 )
				);
			}
			if ( preg_match( '/\{\{\s*(product\.(price_formatted|regular_price_formatted|discount_percent|discount_amount_formatted)|copy\.save)\s*\}\}/i', $encoded ) ) {
				return new \WP_Error(
					'apas_forbidden_price_binding',
					__( 'Catalog meta_overlay templates must not bind price variables.', 'abdelhamed-product-ad-studio' ),
					array( 'status' => 400 )
				);
			}
		}

		$allowed_types = array( 'image', 'text', 'shape', 'badge', 'gradient', 'group' );
		foreach ( $template['layers'] as $layer ) {
			if ( ! is_array( $layer ) || empty( $layer['id'] ) || empty( $layer['type'] ) || empty( $layer['frame'] ) ) {
				return new \WP_Error(
					'apas_invalid_layer',
					__( 'Every template layer must include id, type, and frame.', 'abdelhamed-product-ad-studio' ),
					array( 'status' => 400 )
				);
			}
			if ( ! in_array( $layer['type'], $allowed_types, true ) ) {
				return new \WP_Error(
					'apas_invalid_layer_type',
					__( 'Unsupported layer type in template.', 'abdelhamed-product-ad-studio' ),
					array( 'status' => 400 )
				);
			}
		}

		return true;
	}

	/**
	 * Save a validated user custom template as a apas_template CPT post.
	 *
	 * @since 1.0.0
	 * @param array<string, mixed> $template Validated template array.
	 * @return array<string, mixed>|\WP_Error
	 */
	public static function save_custom( array $template ) {
		if ( empty( $template['id'] ) ) {
			$template['id'] = 'custom-' . substr( md5( wp_json_encode( $template ) . microtime( true ) ), 0, 8 );
		}
		if ( empty( $template['version'] ) ) {
			$template['version'] = 1;
		}
		$template['schema'] = 1;

		$valid = self::validate( $template );
		if ( is_wp_error( $valid ) ) {
			return $valid;
		}

		$post_id = wp_insert_post(
			array(
				'post_type'    => self::CPT_SLUG,
				'post_status'  => 'publish',
				'post_author'  => get_current_user_id(),
				'post_title'   => sanitize_text_field( (string) $template['name']['en'] ),
				'post_name'    => sanitize_title( (string) $template['id'] ),
				'post_content' => wp_slash( wp_json_encode( $template ) ),
			),
			true
		);

		if ( is_wp_error( $post_id ) ) {
			return $post_id;
		}

		$template['post_id']   = (int) $post_id;
		$template['is_custom'] = true;

		return $template;
	}

	/**
	 * Delete a user custom template by CPT post ID.
	 *
	 * @since 1.0.0
	 * @param int $post_id Post ID.
	 * @return bool|\WP_Error
	 */
	public static function delete_custom( $post_id ) {
		$post = get_post( absint( $post_id ) );
		if ( ! $post || self::CPT_SLUG !== $post->post_type ) {
			return new \WP_Error(
				'apas_template_not_found',
				__( 'Custom template not found.', 'abdelhamed-product-ad-studio' ),
				array( 'status' => 404 )
			);
		}

		$deleted = wp_delete_post( (int) $post->ID, true );
		return false !== $deleted;
	}

	/**
	 * Read all JSON files from a local plugin directory via WP_Filesystem.
	 *
	 * @since 1.0.0
	 * @param string $dir Absolute directory path.
	 * @return array<int, array<string, mixed>>
	 */
	private static function read_json_directory( $dir ) {
		if ( ! is_dir( $dir ) ) {
			return array();
		}

		global $wp_filesystem;
		if ( ! $wp_filesystem ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			WP_Filesystem();
		}

		$files = glob( trailingslashit( $dir ) . '*.json' );
		if ( ! is_array( $files ) ) {
			return array();
		}

		sort( $files );
		$items = array();

		foreach ( $files as $file ) {
			$raw = $wp_filesystem ? $wp_filesystem->get_contents( $file ) : false;
			if ( ! is_string( $raw ) || '' === $raw ) {
				continue;
			}
			$decoded = json_decode( $raw, true );
			if ( is_array( $decoded ) ) {
				$items[] = $decoded;
			}
		}

		return $items;
	}

	/**
	 * Load user-saved custom templates from CPT posts.
	 *
	 * @since 1.0.0
	 * @return array<int, array<string, mixed>>
	 */
	private static function get_custom_templates() {
		$posts = get_posts(
			array(
				'post_type'      => self::CPT_SLUG,
				'post_status'    => 'publish',
				'posts_per_page' => 100,
				'orderby'        => 'date',
				'order'          => 'DESC',
				'no_found_rows'  => true,
			)
		);

		$templates = array();
		foreach ( $posts as $post ) {
			$decoded = json_decode( (string) $post->post_content, true );
			if ( is_array( $decoded ) ) {
				$decoded['post_id']   = (int) $post->ID;
				$decoded['is_custom'] = true;
				$templates[]          = $decoded;
			}
		}

		return $templates;
	}
}
