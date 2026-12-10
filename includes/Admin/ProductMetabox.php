<?php
/**
 * Product edit screen metabox showing Create creatives button, history, and catalog status.
 *
 * @package AbdelhamedAdStudio\Admin
 */

namespace AbdelhamedAdStudio\Admin;

use AbdelhamedAdStudio\Domain\CatalogStore;
use AbdelhamedAdStudio\Domain\CreativeStore;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Registers and renders the "Ad creatives" metabox on classic WooCommerce product edit screens.
 *
 * @since 1.0.0
 */
final class ProductMetabox {

	/**
	 * Attach hooks.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function register() {
		add_action( 'add_meta_boxes', array( $this, 'add_meta_box' ) );
	}

	/**
	 * Register the metabox on the product edit screen.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public function add_meta_box() {
		if ( ! current_user_can( 'edit_products' ) ) {
			return;
		}

		add_meta_box(
			'apas-product-creatives',
			__( 'Ad creatives', 'abdelhamed-product-ad-studio' ),
			array( $this, 'render' ),
			'product',
			'side',
			'default'
		);
	}

	/**
	 * Render metabox HTML.
	 *
	 * @since 1.0.0
	 * @param \WP_Post $post Current product post object.
	 * @return void
	 */
	public function render( \WP_Post $post ) {
		$product = wc_get_product( (int) $post->ID );
		if ( ! $product instanceof \WC_Product ) {
			echo '<p>' . esc_html__( 'Save the product first to generate ad creatives.', 'abdelhamed-product-ad-studio' ) . '</p>';
			return;
		}

		$editor_url = add_query_arg(
			array(
				'page'    => Menu::SLUG_EDITOR,
				'product' => (int) $product->get_id(),
			),
			admin_url( 'admin.php' )
		);

		$catalog_url = add_query_arg(
			array(
				'page' => Menu::SLUG_CATALOG,
				'ids'  => (int) $product->get_id(),
			),
			admin_url( 'admin.php' )
		);

		$creatives = CreativeStore::list_for_product( (int) $product->get_id(), 50 );
		$count     = count( $creatives );
		$recent    = array_slice( $creatives, 0, 6 );
		$catalog   = CatalogStore::get_item_status( $product );

		$status_labels = array(
			'fresh'   => __( 'Up to date', 'abdelhamed-product-ad-studio' ),
			'stale'   => __( 'Stale', 'abdelhamed-product-ad-studio' ),
			'missing' => __( 'Not generated', 'abdelhamed-product-ad-studio' ),
		);
		$status_colors = array(
			'fresh'   => '#059669',
			'stale'   => '#D97706',
			'missing' => '#64748B',
		);

		$status_key   = isset( $status_labels[ $catalog['status'] ] ) ? $catalog['status'] : 'missing';
		$status_label = $status_labels[ $status_key ];
		$status_color = $status_colors[ $status_key ];
		?>
		<div class="apas-metabox">
			<p style="margin-top:0;">
				<a href="<?php echo esc_url( $editor_url ); ?>" class="button button-primary button-large" style="width:100%;text-align:center;">
					<?php esc_html_e( 'Create creatives', 'abdelhamed-product-ad-studio' ); ?>
				</a>
			</p>

			<p style="display:flex;align-items:center;justify-content:space-between;margin:10px 0;padding:8px 10px;background:#f6f7f7;border-radius:4px;">
				<span>
					<strong><?php esc_html_e( 'Catalog:', 'abdelhamed-product-ad-studio' ); ?></strong>
					<span style="color:<?php echo esc_attr( $status_color ); ?>;font-weight:600;">
						● <?php echo esc_html( $status_label ); ?>
					</span>
				</span>
				<?php if ( current_user_can( 'manage_woocommerce' ) ) : ?>
					<a href="<?php echo esc_url( $catalog_url ); ?>"><?php esc_html_e( 'Studio', 'abdelhamed-product-ad-studio' ); ?></a>
				<?php endif; ?>
			</p>

			<p style="margin:8px 0 6px;">
				<?php
				printf(
					/* translators: %d: Number of saved creatives. */
					esc_html( _n( '%d saved creative', '%d saved creatives', $count, 'abdelhamed-product-ad-studio' ) ),
					(int) $count
				);
				?>
			</p>

			<?php if ( ! empty( $recent ) ) : ?>
				<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
					<?php foreach ( $recent as $item ) : ?>
						<a href="<?php echo esc_url( get_edit_post_link( (int) $item['id'] ) ); ?>" target="_blank" rel="noopener noreferrer" style="display:block;border:1px solid #dcdcde;border-radius:4px;overflow:hidden;">
							<img src="<?php echo esc_url( ! empty( $item['thumb_url'] ) ? $item['thumb_url'] : $item['url'] ); ?>" alt="" style="width:100%;height:68px;object-fit:cover;display:block;" />
						</a>
					<?php endforeach; ?>
				</div>
				<a href="<?php echo esc_url( $editor_url ); ?>"><?php esc_html_e( 'View all in Editor →', 'abdelhamed-product-ad-studio' ); ?></a>
			<?php endif; ?>
		</div>
		<?php
	}
}
