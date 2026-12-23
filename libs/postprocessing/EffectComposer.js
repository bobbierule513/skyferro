THREE.EffectComposer = function ( renderer, renderTarget ) {

	this.renderer = renderer;

	this.renderTarget1 = renderTarget;

	if ( this.renderTarget1 === undefined ) {

		var width = window.innerWidth || 1;
		var height = window.innerHeight || 1;

		this.renderTargetParameters = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBFormat, stencilBuffer: false };
		this.renderTarget1 = new THREE.WebGLRenderTarget( width, height, this.renderTargetParameters );

	}

	this.renderTarget2 = this.renderTarget1.clone();

	this.writeBuffer = this.renderTarget1;
	this.readBuffer = this.renderTarget2;

	this.passes = [];

};

THREE.EffectComposer.prototype = {

	swapBuffers: function() {

		var tmp = this.readBuffer;
		this.readBuffer = this.writeBuffer;
		this.writeBuffer = tmp;

	},

	addPass: function ( pass ) {

		this.passes.push( pass );

	},

	render: function ( delta ) {

		this.writeBuffer = this.renderTarget1;
		this.readBuffer = this.renderTarget2;

		var pass, i, il = this.passes.length;

		for ( i = 0; i < il; i ++ ) {

			pass = this.passes[ i ];

			if ( !pass.enabled ) continue;

			pass.render( this.renderer, this.writeBuffer, this.readBuffer, delta );

			if ( pass.needsSwap ) {

				this.swapBuffers();

			}

		}

	}

};

THREE.EffectComposer.fresh = function () {

	// shared ortho camera

	THREE.EffectComposer.initWidth = window.innerWidth || 1;
	THREE.EffectComposer.initHeight = window.innerHeight || 1;

	THREE.EffectComposer.camera = new THREE.OrthographicCamera( THREE.EffectComposer.initWidth / - 2, THREE.EffectComposer.initWidth / 2, THREE.EffectComposer.initHeight / 2, THREE.EffectComposer.initHeight / - 2, -10000, 10000 );

	// shared fullscreen quad scene

	THREE.EffectComposer.geometry = new THREE.PlaneGeometry( 1, 1 );
	THREE.EffectComposer.geometry.applyMatrix( new THREE.Matrix4().makeRotationX( Math.PI / 2 ) );

	THREE.EffectComposer.quad = new THREE.Mesh( THREE.EffectComposer.geometry, null );
	THREE.EffectComposer.quad.position.z = -100;
	THREE.EffectComposer.quad.scale.set( THREE.EffectComposer.initWidth, THREE.EffectComposer.initHeight, 1 );

	THREE.EffectComposer.scene = new THREE.Scene();
	THREE.EffectComposer.scene.add( THREE.EffectComposer.quad );
	THREE.EffectComposer.scene.add( THREE.EffectComposer.camera );

};

THREE.EffectComposer.fresh();
