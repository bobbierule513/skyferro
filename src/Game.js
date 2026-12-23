'use strict';

var racer = racer || {};

racer.Game = function(opts)
{
	var self = this;

	this.document = opts.document || document;

	this.active = true;
	this.displayHUD = opts.hud == undefined ? true : opts.hud;
	this.width = opts.width == undefined ? window.innerWidth : opts.width;
	this.height = opts.height == undefined ? window.innerHeight : opts.height;
	
	this.difficulty = opts.difficulty == undefined ? 0 : opts.difficulty;

	this.track = racer.tracks[ opts.track == undefined ? 'Cityscape' : opts.track ];

	this.controlType = opts.controlType == undefined ? 1 : opts.controlType;
	
	// 0 == low, 1 == mid, 2 == high, 3 == very high
	this.quality = opts.quality == undefined ? 3 : opts.quality;

	if(this.quality === 0)
	{
		this.width = Math.round(this.width / 2);
		this.height = Math.round(this.height / 2);
	}

	this.renderer = null;
	this.manager = null;
	this.components = {};
	this.extras = {
		vignetteColor: new THREE.Color(this.track.vignette)
	};

	this.containers = {};
	this.containers.main = opts.container == undefined ? document.body : opts.container;
	this.containers.overlay = opts.overlay == undefined ? document.body : opts.overlay;

	this.mode = opts.mode || 'rivals';
	this.skin = opts.skin || 0;
	this.ship = opts.ship || 'ferro';
	this.levels = opts.levels || null;
	this.sprint = !!opts.sprint;
	this.onFrame = null;
	this.trail = opts.trail || 0;
	this.panel = opts.panel || null;
	this.onResult = opts.onResult || function(){};

	this.godmode = opts.godmode == undefined ? false : opts.godmode;

	this.hud = null;

	this.race = null;

	this.composers = {
		game: null
	};

	this.net = opts.net || null;       // racing with other people
	this.roster = opts.roster || null;
	this.abort = new AbortController(); // takes every listener down with the game
	this.signal = this.abort.signal;

	this.initRenderer();

	function onKeyPress(event)
	{
		if(event.key === 'Escape' && self.race && self.active && !self.net) self.reset();
	}

	this.document.addEventListener('keydown', onKeyPress, {signal: this.signal});

	var wait = null;
	window.addEventListener('resize', function()
	{
		clearTimeout(wait);
		wait = setTimeout(function() { self.resize(); }, 150);
	}, {signal: this.signal});
}

/** Starts the race and the frame loop. Call again after a race to play another. */
racer.Game.prototype.start = function()
{
	var self = this;

	this.manager.setCurrent("game");
	this.manager.time = performance.now();
	this.active = true;
	this.listenToTouch(true);
	this.reset();

	function frame()
	{
		if(!self.active) return;
		requestAnimationFrame(frame);
		self.manager.renderCurrent();
	}
	frame();
}

/** Clears everything away, so another game can be built on the same page. */
racer.Game.prototype.dispose = function()
{
	this.active = false;
	this.abort.abort();
	racer.Audio.silence();
	if(this.race) this.race.living.openBridge(false); // generated maps are kept and used again
	if(this.hud) this.hud.canvas.remove();
	this.renderer.domElement.remove();
	var lose = this.renderer.context.getExtension('WEBGL_lose_context');
	if(lose) lose.loseContext();
	this.race = null;
}

racer.Game.prototype.listenToTouch = function(on)
{
	var touch = this.race.player.ship.touchController;
	if(touch) touch.active = on;
}

racer.Game.prototype.reset = function()
{
	racer.Audio.silence();
	this.race.start();
	racer.Audio.play('bg');
	racer.Audio.play('wind');
	racer.Audio.volume('wind', 0.35);
}

racer.Game.prototype.init = function()
{
	this.initHUD();
	
	this.track.buildMaterials(this.quality);

	this.track.buildScenes(this, this.quality);

	this.initGameComposer();
}

racer.Game.prototype.load = function(opts)
{
	this.track.load(opts, this.quality);
}

racer.Game.prototype.displayScore = function(result)
{
	this.active = false;
	this.listenToTouch(false); // lets the results page scroll
	racer.Audio.silence();
	this.onResult(result);
}

racer.Game.prototype.initRenderer = function()
{
	var renderer = new THREE.WebGLRenderer({
		antialias: false,
		clearColor: 0x000000
	});

	// desktop + quality mid or high
	if(this.quality > 2)
	{
		renderer.physicallyBasedShading = true;
		renderer.gammaInput = true;
		renderer.gammaOutput = true;
		renderer.shadowMapEnabled = !!this.track.light.shadows; // on without a shadow light breaks the shaders
		renderer.shadowMapSoft = true;
	}

	renderer.autoClear = false;
	renderer.sortObjects = false;
	renderer.setSize( this.width, this.height );
	renderer.domElement.style.position = "relative";

	THREE.EffectComposer.fresh(); // its shared parts belong to one renderer
	this.containers.main.appendChild( renderer.domElement );
	this.renderer = renderer;
	this.manager = new racer.RenderManager(renderer);
}

racer.Game.prototype.initHUD = function()
{
	if(!this.displayHUD) return;
	this.hud = new racer.HUD({
		width: this.width,
		height: this.height,
		font: "BebasNeueRegular",
		bg: this.track.lib.get("images", "hud.bg"),
		speed: this.track.lib.get("images", "hud.speed"),
		shield: this.track.lib.get("images", "hud.shield")
	});
	this.containers.overlay.appendChild(this.hud.canvas);
}

racer.Game.prototype.initGameComposer = function()
{
	var renderTargetParameters = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBFormat, stencilBuffer: false };
	var renderTarget = new THREE.WebGLRenderTarget( this.width, this.height, renderTargetParameters );

	// GAME COMPOSER
	var renderSky = new THREE.RenderPass( this.manager.get("sky").scene, this.manager.get("sky").camera );

	var renderModel = new THREE.RenderPass( this.manager.get("game").scene, this.manager.get("game").camera );
	renderModel.clear = false;

	this.composers.game = new THREE.EffectComposer( this.renderer, renderTarget );

	var effectScreen = new THREE.ShaderPass( THREE.ShaderExtras[ "screen" ] );
	effectScreen.renderToScreen = true;

	var effectHex = new THREE.ShaderPass( racer.Shaders[ "hexvignette" ] );
	effectHex.uniforms[ 'size' ].value = 512.0 * (this.width/1633);
	effectHex.uniforms[ 'rx' ].value = this.width;
	effectHex.uniforms[ 'ry' ].value = this.height;
	effectHex.uniforms[ 'tHex' ].texture = this.track.lib.get("textures", "hex");
	effectHex.uniforms[ 'color' ].value = this.extras.vignetteColor;

	effectHex.renderToScreen = true;

	this.composers.game.addPass( renderSky );
	this.composers.game.addPass( renderModel );

	// desktop + quality mid or high
	if(this.quality > 2)
	{
		var effectBloom = new THREE.BloomPass( 0.8, 25, 4 , 256);

		this.composers.game.addPass( effectBloom );
	}

	// desktop + quality low, mid or high
	// OR
	// mobile + quality mid or high
	if(this.quality > 0)
		this.composers.game.addPass( effectHex );
	else
		this.composers.game.addPass( effectScreen );
}

/** Follows the window, so the picture isn't stretched after a resize or a turned phone. */
racer.Game.prototype.resize = function()
{
	if(!this.race || !this.composers.game) return;

	var scale = this.quality === 0 ? 0.5 : 1;
	this.width = Math.round(window.innerWidth * scale);
	this.height = Math.round(window.innerHeight * scale);
	this.renderer.setSize(this.width, this.height);

	var scenes = ['sky', 'game'];
	for(var i = 0; i < scenes.length; i++)
	{
		var camera = this.manager.get(scenes[i]).camera;
		camera.aspect = this.width / this.height;
		camera.updateProjectionMatrix();
	}

	var old = this.composers.game;
	this.renderer.deallocateRenderTarget(old.renderTarget1);
	this.renderer.deallocateRenderTarget(old.renderTarget2);
	this.initGameComposer();

	if(this.hud) this.hud.resize(this.width, this.height);
}

racer.Game.prototype.createMesh = function(parent, geometry, x, y, z, mat)
{
	geometry.computeTangents();

	var mesh = new THREE.Mesh( geometry, mat );
	mesh.position.set( x, y, z );
	parent.add(mesh);

	// desktop + quality mid or high
	if(this.quality > 2)
	{
		mesh.castShadow = true;
		mesh.receiveShadow = true;
	}

	return mesh;
}

racer.Game.prototype.tweakShipControls = function(c)
{
	if(this.difficulty == 1)
	{
		c.airResist = 0.035;
		c.airDrift = 0.07;
		c.thrust = 0.035;
		c.airBrake = 0.04;
		c.maxSpeed = 9.6;
		c.boosterSpeed = c.maxSpeed * 0.35;
		c.boosterDecay = 0.007;
		c.angularSpeed = 0.0140;
		c.airAngularSpeed = 0.0165;
		c.rollAngle = 0.6;
		c.shieldDamage = 0.03;
		c.collisionSpeedDecrease = 0.8;
		c.collisionSpeedDecreaseCoef = 0.5;
		c.rollLerp = 0.1;
		c.driftLerp = 0.4;
		c.angularLerp = 0.4;
	}
	else if(this.difficulty == 0)
	{
		c.airResist = 0.02;
		c.airDrift = 0.06;
		c.thrust = 0.02;
		c.airBrake = 0.025;
		c.maxSpeed = 7.0;
		c.boosterSpeed = c.maxSpeed * 0.5;
		c.boosterDecay = 0.007;
		c.angularSpeed = 0.0125;
		c.airAngularSpeed = 0.0135;
		c.rollAngle = 0.6;
		c.shieldDamage = 0.06;
		c.collisionSpeedDecrease = 0.8;
		c.collisionSpeedDecreaseCoef = 0.5;
		c.rollLerp = 0.07;
		c.driftLerp = 0.3;
		c.angularLerp = 0.4;
	}
}
