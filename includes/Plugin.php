<?php
/**
 * Main plugin coordinator.
 *
 * @package AbdelhamedAdStudio
 */

namespace AbdelhamedAdStudio;

use AbdelhamedAdStudio\Admin\Assets;
use AbdelhamedAdStudio\Admin\Menu;
use AbdelhamedAdStudio\Admin\Notices;
use AbdelhamedAdStudio\Admin\ProductMetabox;
use AbdelhamedAdStudio\Admin\ProductsListActions;
use AbdelhamedAdStudio\Domain\CatalogStore;
use AbdelhamedAdStudio\Domain\TemplateRepository;
use AbdelhamedAdStudio\Feed\MetaFeed;
use AbdelhamedAdStudio\Rest\BrandKitController;
use AbdelhamedAdStudio\Rest\CatalogController;
use AbdelhamedAdStudio\Rest\CreativesController;
use AbdelhamedAdStudio\Rest\ImageController;
use AbdelhamedAdStudio\Rest\ProductsController;
use AbdelhamedAdStudio\Rest\TemplatesController;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Wires all plugin subsystems cleanly.
 *
 * @since 1.0.0
 */
final class Plugin {

	/**
	 * Singleton instance.
	 *
	 * @var self|null
	 */
	private static $instance = null;

	/**
	 * Whether init() has already run.
	 *
	 * @var bool
	 */
	private $initialized = false;

	/**
	 * Return the singleton plugin instance.
	 *
	 * @since 1.0.0
	 * @return self
	 */
	public static function instance() {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}

		return self::$instance;
	}

	/**
	 * Prevent direct instantiation.
	 */
	private function __construct() {}

	/**
	 * Return default plugin settings.
	 *
	 * @since 1.0.0
	 * @return array<string, mixed>
	 */
	public static function default_settings() {
		return array(
			'keep_files_on_uninstall' => true,
			'feed_key'                => wp_generate_password( 32, false, false ),
			'feed_enabled'            => false,
			'feed_id_format'          => 'sku_or_wc_post',
			'feed_multi_ratio_tags'   => true,
			'catalog_price_mode'      => 'meta_overlay',
			'jpeg_quality'            => 0.9,
			'meta_for_wc_sync'        => false,
			'onboarding_completed'    => false,
		);
	}

	/**
	 * Run on plugin activation (no forced dashboard redirect).
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function activate() {
		if ( false === get_option( APAS_OPTION_SETTINGS, false ) ) {
			add_option( APAS_OPTION_SETTINGS, self::default_settings(), '', false );
		}
	}

	/**
	 * Run on plugin deactivation.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function deactivate() {
		wp_clear_scheduled_hook( 'apas_rebuild_meta_feed' );
		delete_transient( CatalogStore::STALE_TRANSIENT );
	}

	/**
	 * Initialize plugin hooks and services.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function init() {
		if ( $this->initialized ) {
			return;
		}

		$this->initialized = true;

		add_action( 'init', array( TemplateRepository::class, 'register_post_type' ) );
		add_action( 'rest_api_init', array( $this, 'register_rest_routes' ) );

		// Invalidate stale catalog count transient when products or variations change.
		add_action( 'woocommerce_update_product', array( CatalogStore::class, 'invalidate_stale_cache' ) );
		add_action( 'woocommerce_update_product_variation', array( CatalogStore::class, 'invalidate_stale_cache' ) );

		$meta_feed = new MetaFeed();
		$meta_feed->register();

		if ( is_admin() ) {
			$menu    = new Menu();
			$assets  = new Assets( $menu );
			$metabox = new ProductMetabox();
			$actions = new ProductsListActions();
			$notices = new Notices();

			$menu->register();
			$assets->register();
			$metabox->register();
			$actions->register();
			$notices->register();
		}
	}

	/**
	 * Register all authenticated REST API controllers.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register_rest_routes() {
		$controllers = array(
			new ProductsController(),
			new ImageController(),
			new CreativesController(),
			new CatalogController(),
			new BrandKitController(),
			new TemplatesController(),
		);

		foreach ( $controllers as $controller ) {
			$controller->register_routes();
		}
	}
}
