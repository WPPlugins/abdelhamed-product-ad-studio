module.exports = ( api ) => {
	const isTestEnv = api.env( 'test' );

	return {
		presets: [ '@wordpress/babel-preset-default' ],
		plugins: isTestEnv
			? []
			: [
					[
						'@babel/plugin-transform-react-jsx',
						{
							pragma: 'wp.element.createElement',
							pragmaFrag: 'wp.element.Fragment',
							runtime: 'classic',
						},
					],
			  ],
	};
};
