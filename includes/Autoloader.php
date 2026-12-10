<?php
/**
 * PSR-4-style autoloader for the Abdelhamed Product Ad Studio namespace.
 *
 * @package AbdelhamedAdStudio
 */

namespace AbdelhamedAdStudio;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Autoloads classes in the Abdelhamed Product Ad Studio namespace from the includes/ directory.
 *
 * @since 1.0.0
 */
final class Autoloader {

	/**
	 * Namespace prefix handled by this autoloader.
	 *
	 * @var string
	 */
	const PREFIX = 'AbdelhamedAdStudio\\';

	/**
	 * Whether the autoloader has already been registered.
	 *
	 * @var bool
	 */
	private static $registered = false;

	/**
	 * Register the autoloader with SPL.
	 *
	 * @since 1.0.0
	 * @return void
	 */
	public static function register() {
		if ( self::$registered ) {
			return;
		}

		spl_autoload_register( array( __CLASS__, 'autoload' ) );
		self::$registered = true;
	}

	/**
	 * Resolve a fully-qualified class name inside the Abdelhamed Product Ad Studio namespace to its file path.
	 *
	 * @since 1.0.0
	 * @param string $class_name Fully-qualified class name.
	 * @return void
	 */
	public static function autoload( $class_name ) {
		$prefix_length = strlen( self::PREFIX );

		if ( 0 !== strncmp( self::PREFIX, $class_name, $prefix_length ) ) {
			return;
		}

		$relative_class = substr( $class_name, $prefix_length );
		$relative_path  = str_replace( '\\', DIRECTORY_SEPARATOR, $relative_class ) . '.php';
		$file_path      = APAS_PLUGIN_DIR . 'includes' . DIRECTORY_SEPARATOR . $relative_path;

		if ( is_readable( $file_path ) ) {
			require_once $file_path;
		}
	}
}
