<?php
/**
 * Admin menu registration for Abdelhamed Product Ad Studio.
 *
 * @package AbdelhamedAdStudio\Admin
 */

namespace AbdelhamedAdStudio\Admin;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers the plugin's admin pages and passes screen bootstrap config via data attributes (zero JS globals).
 *
 * @since 1.0.0
 */
final class Menu {

	/**
	 * Top-level menu slug (Catalog Studio).
	 *
	 * @var string
	 */
	const SLUG_CATALOG = 'apas-catalog';

	/**
	 * Brand Kit submenu slug.
	 *
	 * @var string
	 */
	const SLUG_BRAND_KIT = 'apas-brand-kit';

	/**
	 * Settings submenu slug.
	 *
	 * @var string
	 */
	const SLUG_SETTINGS = 'apas-settings';

	/**
	 * Hidden Editor screen slug.
	 *
	 * @var string
	 */
	const SLUG_EDITOR = 'apas-editor';

	/**
	 * Map of WordPress screen hook suffix => JS/CSS build entry name.
	 *
	 * @var array<string, string>
	 */
	private $screen_entries = array();

	/**
	 * Attach hooks.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register() {
		add_action( 'admin_menu', array( $this, 'register_pages' ) );
	}

	/**
	 * Register top-level and submenu pages.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_pages() {
		$catalog_hook = add_menu_page(
			__( 'Abdelhamed Ad Studio — Catalog Studio', 'abdelhamed-product-ad-studio' ),
			__( 'Ad Studio', 'abdelhamed-product-ad-studio' ),
			'manage_woocommerce',
			self::SLUG_CATALOG,
			array( $this, 'render_catalog_page' ),
			'dashicons-images-alt2',
			56
		);

		$this->register_screen_entry( $catalog_hook, 'catalog' );

		$catalog_sub_hook = add_submenu_page(
			self::SLUG_CATALOG,
			__( 'Catalog Studio', 'abdelhamed-product-ad-studio' ),
			__( 'Catalog Studio', 'abdelhamed-product-ad-studio' ),
			'manage_woocommerce',
			self::SLUG_CATALOG,
			array( $this, 'render_catalog_page' )
		);

		$this->register_screen_entry( $catalog_sub_hook, 'catalog' );

		$brand_kit_hook = add_submenu_page(
			self::SLUG_CATALOG,
			__( 'Brand Kit', 'abdelhamed-product-ad-studio' ),
			__( 'Brand Kit', 'abdelhamed-product-ad-studio' ),
			'manage_woocommerce',
			self::SLUG_BRAND_KIT,
			array( $this, 'render_brand_kit_page' )
		);

		$this->register_screen_entry( $brand_kit_hook, 'brand-kit' );

		$settings_hook = add_submenu_page(
			self::SLUG_CATALOG,
			__( 'Settings', 'abdelhamed-product-ad-studio' ),
			__( 'Settings', 'abdelhamed-product-ad-studio' ),
			'manage_woocommerce',
			self::SLUG_SETTINGS,
			array( $this, 'render_settings_page' )
		);

		$this->register_screen_entry( $settings_hook, 'settings' );

		// Hidden page accessible via admin.php?page=apas-editor&product=ID.
		$editor_hook = add_submenu_page(
			'',
			__( 'Creative Editor', 'abdelhamed-product-ad-studio' ),
			__( 'Creative Editor', 'abdelhamed-product-ad-studio' ),
			'edit_products',
			self::SLUG_EDITOR,
			array( $this, 'render_editor_page' )
		);

		$this->register_screen_entry( $editor_hook, 'editor' );
	}

	/**
	 * Return the build entry name for a given admin screen hook suffix, or null.
	 *
	 * @since 1.0.0
	 * @param string $hook_suffix Current admin screen hook suffix.
	 * @return string|null
	 */
	public function get_entry_for_hook( $hook_suffix ) {
		if ( isset( $this->screen_entries[ $hook_suffix ] ) ) {
			return $this->screen_entries[ $hook_suffix ];
		}

		return null;
	}

	/**
	 * Render the Catalog Studio screen mount container.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function render_catalog_page() {
		$this->render_app_container( 'catalog', 'manage_woocommerce' );
	}

	/**
	 * Render the Brand Kit screen mount container.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function render_brand_kit_page() {
		$this->render_app_container( 'brand-kit', 'manage_woocommerce' );
	}

	/**
	 * Render the Settings screen mount container.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function render_settings_page() {
		$this->render_app_container( 'settings', 'manage_woocommerce' );
	}

	/**
	 * Render the Creative Editor screen mount container.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function render_editor_page() {
		$this->render_app_container( 'editor', 'edit_products' );
	}

	/**
	 * Record a valid hook suffix mapping.
	 *
	 * @since 1.0.0
	 * @param string|false $hook_suffix Hook suffix returned by add_*_page().
	 * @param string       $entry       Build entry slug.
	 * @return void
	 */
	private function register_screen_entry( $hook_suffix, $entry ) {
		if ( is_string( $hook_suffix ) && '' !== $hook_suffix ) {
			$this->screen_entries[ $hook_suffix ] = $entry;
		}
	}

	/**
	 * Output the React mount node with local fonts/elements bootstrap config in data-config.
	 *
	 * @since 1.0.0
	 * @param string $screen     Screen slug.
	 * @param string $capability Required user capability.
	 * @return void
	 */
	private function render_app_container( $screen, $capability ) {
		if ( ! current_user_can( $capability ) ) {
			wp_die(
				esc_html__( 'You do not have permission to access this page.', 'abdelhamed-product-ad-studio' ),
				403
			);
		}

		// phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only navigation query params for admin screen initialization.
		$product_id = isset( $_GET['product'] ) ? absint( wp_unslash( $_GET['product'] ) ) : 0;
		$ids_param  = isset( $_GET['ids'] ) ? sanitize_text_field( wp_unslash( $_GET['ids'] ) ) : '';
		$status_arg = isset( $_GET['status'] ) ? sanitize_key( wp_unslash( $_GET['status'] ) ) : 'all';
		$onboarding = isset( $_GET['onboarding'] ) && '1' === sanitize_text_field( wp_unslash( $_GET['onboarding'] ) );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended

		$config = array(
			'screen'     => $screen,
			'productId'  => $product_id,
			'initialIds' => $ids_param,
			'status'     => $status_arg,
			'onboarding' => $onboarding,
			'isRtl'      => is_rtl(),
			'locale'     => determine_locale(),
			'adminUrl'   => admin_url( 'admin.php' ),
			'restBase'   => rest_url( APAS_REST_NAMESPACE ),
			'nonce'      => wp_create_nonce( 'wp_rest' ),
			'assetsUrl'  => APAS_PLUGIN_URL . 'assets/',
			'fonts'      => $this->read_fonts_manifest(),
			'elements'   => $this->read_elements_map(),
		);

		printf(
			'<div class="wrap apas-admin-wrap"><div id="apas-app" class="apas-app" data-screen="%1$s" data-config="%2$s"></div><noscript><p>%3$s</p></noscript></div>',
			esc_attr( $screen ),
			esc_attr( (string) wp_json_encode( $config ) ),
			esc_html__( 'Abdelhamed Product Ad Studio requires JavaScript enabled in your browser to render ad creatives locally.', 'abdelhamed-product-ad-studio' )
		);
	}

	/**
	 * Load bundled local font manifest entries with local plugin URLs.
	 *
	 * @since 1.0.0
	 * @return array<int, array<string, mixed>>
	 */
	private function read_fonts_manifest() {
		$path = APAS_PLUGIN_DIR . 'assets/fonts/manifest.json';
		if ( ! is_readable( $path ) ) {
			return array();
		}

		global $wp_filesystem;
		if ( ! $wp_filesystem ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			WP_Filesystem();
		}

		$raw   = $wp_filesystem ? $wp_filesystem->get_contents( $path ) : false;
		$items = is_string( $raw ) ? json_decode( $raw, true ) : array();
		if ( ! is_array( $items ) ) {
			return array();
		}

		$out = array();
		foreach ( $items as $item ) {
			if ( ! is_array( $item ) || empty( $item['file'] ) ) {
				continue;
			}
			$out[] = array(
				'key'          => (string) ( $item['key'] ?? '' ),
				'family'       => (string) ( $item['family'] ?? '' ),
				'weight'       => (string) ( $item['weight'] ?? '500' ),
				'unicodeRange' => (string) ( $item['unicodeRange'] ?? '' ),
				'url'          => APAS_PLUGIN_URL . 'assets/fonts/' . basename( (string) $item['file'] ),
			);
		}

		return $out;
	}

	/**
	 * Load bundled local SVG elements map (name => SVG string).
	 *
	 * @since 1.0.0
	 * @return array<string, string>
	 */
	private function read_elements_map() {
		$dir = APAS_PLUGIN_DIR . 'assets/elements';
		if ( ! is_dir( $dir ) ) {
			return array();
		}

		global $wp_filesystem;
		if ( ! $wp_filesystem ) {
			require_once ABSPATH . 'wp-admin/includes/file.php';
			WP_Filesystem();
		}

		$files = glob( trailingslashit( $dir ) . '*.svg' );
		if ( ! is_array( $files ) ) {
			return array();
		}

		$map = array();
		foreach ( $files as $file ) {
			$name = basename( $file, '.svg' );
			$svg  = $wp_filesystem ? $wp_filesystem->get_contents( $file ) : false;
			if ( is_string( $svg ) && '' !== $svg ) {
				$map[ $name ] = trim( $svg );
			}
		}

		return $map;
	}
}
