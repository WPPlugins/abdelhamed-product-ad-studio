const path = require( 'path' );
const defaultConfig = require( '@wordpress/scripts/config/webpack.config' );

module.exports = {
	...defaultConfig,
	entry: {
		catalog: path.resolve( __dirname, 'src/catalog/index.js' ),
		'brand-kit': path.resolve( __dirname, 'src/brand-kit/index.js' ),
		settings: path.resolve( __dirname, 'src/settings/index.js' ),
		editor: path.resolve( __dirname, 'src/editor/index.js' ),
	},
	output: {
		...defaultConfig.output,
		path: path.resolve( __dirname, 'build' ),
	},
};
