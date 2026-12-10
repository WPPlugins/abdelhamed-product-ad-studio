<?php
/**
 * Products list row action, bulk action, and toggleable Catalog Status column (SPEC.md §7.1, §9.2).
 *
 * @package AbdelhamedAdStudio\Admin
 */

namespace AbdelhamedAdStudio\Admin;

use AbdelhamedAdStudio\Domain\CatalogStore;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Adds "Creatives" row action, "Send to Catalog Studio" bulk action, and status dot column.
 *
 * @since 1.0.0
 */
final class ProductsListActions {

	/**
	 * Bulk action identifier.
	 *
	 * @var string
	 */
	const BULK_ACTION = 'apas_send_to_catalog';

	/**
	 * Product list column key.
	 *
	 * @var string
	 */
	const COLUMN_KEY = 'apas_catalog_status';

	/**
	 * Attach hooks.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register() {
		add_filter( 'post_row_actions', array( $this, 'add_row_action' ), 10, 2 );
		add_filter( 'bulk_actions-edit-product', array( $this, 'add_bulk_action' ) );
		add_filter( 'handle_bulk_actions-edit-product', array( $this, 'handle_bulk_action' ), 10, 3 );
		add_filter( 'manage_edit-product_columns', array( $this, 'add_status_column' ), 20 );
		add_action( 'manage_product_posts_custom_column', array( $this, 'render_status_column' ), 10, 2 );
	}

	/**
	 * Add "Creatives" row action link on product rows.
	 *
	 * @since 1.0.0
	 * @param array<string, string> $actions Existing row actions.
	 * @param \WP_Post              $post    Current post.
	 * @return array<string, string>
	 */
	public function add_row_action( $actions, \WP_Post $post ) {
		if ( 'product' !== $post->post_type || ! current_user_can( 'edit_products' ) ) {
			return $actions;
		}

		$url = add_query_arg(
			array(
				'page'    => Menu::SLUG_EDITOR,
				'product' => (int) $post->ID,
			),
			admin_url( 'admin.php' )
		);

		$actions['apas_creatives'] = sprintf(
			'<a href="%s">%s</a>',
			esc_url( $url ),
			esc_html__( 'Creatives', 'abdelhamed-product-ad-studio' )
		);

		return $actions;
	}

	/**
	 * Add "Send to Catalog Studio" bulk action.
	 *
	 * @since 1.0.0
	 * @param array<string, string> $actions Existing bulk actions.
	 * @return array<string, string>
	 */
	public function add_bulk_action( $actions ) {
		if ( ! current_user_can( 'manage_woocommerce' ) ) {
			return $actions;
		}

		$actions[ self::BULK_ACTION ] = __( 'Send to Catalog Studio', 'abdelhamed-product-ad-studio' );
		return $actions;
	}

	/**
	 * Redirect selected product IDs to Catalog Studio.
	 *
	 * @since 1.0.0
	 * @param string          $redirect_to Default redirect URL.
	 * @param string          $action      Selected bulk action key.
	 * @param array<int, int> $post_ids    Selected product post IDs.
	 * @return string
	 */
	public function handle_bulk_action( $redirect_to, $action, $post_ids ) {
		if ( self::BULK_ACTION !== $action || ! current_user_can( 'manage_woocommerce' ) ) {
			return $redirect_to;
		}

		$ids = array_values( array_filter( array_map( 'absint', (array) $post_ids ) ) );
		if ( empty( $ids ) ) {
			return $redirect_to;
		}

		return add_query_arg(
			array(
				'page' => Menu::SLUG_CATALOG,
				'ids'  => implode( ',', array_slice( $ids, 0, 200 ) ),
			),
			admin_url( 'admin.php' )
		);
	}

	/**
	 * Add a toggleable Catalog status dot column to the Products table.
	 *
	 * @since 1.0.0
	 * @param array<string, string> $columns Existing table columns.
	 * @return array<string, string>
	 */
	public function add_status_column( $columns ) {
		$columns[ self::COLUMN_KEY ] = __( 'Ad Catalog', 'abdelhamed-product-ad-studio' );
		return $columns;
	}

	/**
	 * Render status dot inside the Products list column.
	 *
	 * @since 1.0.0
	 * @param string $column  Column key.
	 * @param int    $post_id Product ID.
	 * @return void
	 */
	public function render_status_column( $column, $post_id ) {
		if ( self::COLUMN_KEY !== $column ) {
			return;
		}

		$product = wc_get_product( (int) $post_id );
		if ( ! $product instanceof \WC_Product ) {
			return;
		}

		$info = CatalogStore::get_item_status( $product );
		$map  = array(
			'fresh'   => array(
				'color' => '#059669',
				'label' => __( 'Catalog images up to date', 'abdelhamed-product-ad-studio' ),
			),
			'stale'   => array(
				'color' => '#D97706',
				'label' => __( 'Catalog images out of date', 'abdelhamed-product-ad-studio' ),
			),
			'missing' => array(
				'color' => '#CBD5E1',
				'label' => __( 'No catalog images yet', 'abdelhamed-product-ad-studio' ),
			),
		);

		$entry = isset( $map[ $info['status'] ] ) ? $map[ $info['status'] ] : $map['missing'];

		printf(
			'<span title="%1$s" aria-label="%1$s" style="display:inline-block;width:12px;height:12px;border-radius:50%%;background:%2$s;vertical-align:middle;"></span>',
			esc_attr( $entry['label'] ),
			esc_attr( $entry['color'] )
		);
	}
}
