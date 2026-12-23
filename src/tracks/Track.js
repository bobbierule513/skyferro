var racer = racer || {};
racer.tracks = racer.tracks || {};

/**
 * What every track shares: cameras, lights, ships and the race itself.
 *
 * A track adds its own:
 *  title, light {ambient, sun, power, from, shadows}, vignette (colour at the screen edges)
 *  features {items, strips, sections, bridge, vents}: see LivingTrack, Items and Vents
 *  load(opts, quality)          fetch files into this.lib
 *  buildMaterials(quality)
 *  buildSky(quality)            returns a cube texture
 *  prepare(quality)             sets collisionMap and heightMap, returns the TrackPath
 *  buildScenery(ctx, scene, quality, path)   returns the mesh that sections fall out of
 *  decorate(scene, path, living)             optional, after the sections are cut
 *  animate(dt, race)                         optional, every frame
 */
racer.Track = {

	lib: null,
	pixelRatio: 2048.0 / 6000.0,
	vignette: 0x458ab1,

	decorate: function() {},
	animate: function() {},

	/** Makes a track out of its own parts plus the shared ones. */
	extend: function(own)
	{
		var track = Object.create(this);
		track.materials = {};
		for(var k in own) track[k] = own[k];
		return track;
	},

	/** Files every track needs. */
	commonAssets: function(quality)
	{
		var dir = quality < 2 ? "textures/" : "textures.full/", list = {
			textures: {
				'hex': dir + "hud/hex.jpg",
				'spark': dir + "particles/spark.png",
				'cloud': dir + "particles/cloud.png",
				'ship.scout.diffuse': dir + "ships/scout/diffuse.jpg",
				'booster.diffuse': dir + "ships/scout/booster/booster.png",
				'booster.sprite': dir + "ships/scout/booster/boostersprite.jpg"
			},
			geometries: {
				'booster': "geometries/booster/booster.js",
				'ship.scout': "geometries/ships/scout/scout.js"
			},
			images: {
				'hud.bg': dir + "hud/hud-bg.png",
				'hud.speed': dir + "hud/hud-fg-speed.png",
				'hud.shield': dir + "hud/hud-fg-shield.png"
			},
			sounds: {
				bg: {src: 'audio/bg.ogg', loop: true},
				crash: {src: 'audio/crash.ogg', loop: false},
				destroyed: {src: 'audio/destroyed.ogg', loop: false},
				boost: {src: 'audio/boost.ogg', loop: false},
				wind: {src: 'audio/wind.ogg', loop: true}
			}
		};

		if(quality >= 2)
		{
			list.textures['ship.scout.specular'] = dir + "ships/scout/specular.jpg";
			list.textures['ship.scout.normal'] = dir + "ships/scout/normal.jpg";
		}
		return list;
	},

	buildScenes: function(ctx, quality)
	{
		// SKYBOX
		var sceneCube = new THREE.Scene();

		var cameraCube = new THREE.PerspectiveCamera( 70, ctx.width / ctx.height, 1, 6000 );
		sceneCube.add( cameraCube );

		var skyshader = THREE.ShaderUtils.lib[ "cube" ];
		skyshader.uniforms[ "tCube" ].texture = this.buildSky(quality);

		var skymaterial = new THREE.ShaderMaterial(
		{
			fragmentShader: skyshader.fragmentShader,
			vertexShader: skyshader.vertexShader,
			uniforms: skyshader.uniforms,
			depthWrite: false
		});

		var mesh = new THREE.Mesh( new THREE.CubeGeometry( 100, 100, 100 ), skymaterial );
		mesh.flipSided = true;

		sceneCube.add(mesh);

		ctx.manager.add("sky", sceneCube, cameraCube);

		// MAIN SCENE
		var camera = new THREE.PerspectiveCamera( 70, ctx.width / ctx.height, 1, 60000 );

		var scene = new THREE.Scene();
		scene.add( camera );
		scene.add( new THREE.AmbientLight( this.light.ambient ) );

		// SUN
		var sun = new THREE.DirectionalLight( this.light.sun, this.light.power, 30000 );
		sun.position.set( this.light.from[0], this.light.from[1], this.light.from[2] );
		sun.lookAt(new THREE.Vector3());

		// desktop + quality mid or high
		if(quality > 2 && this.light.shadows)
		{
			sun.castShadow = true;
			sun.shadowCameraNear = 50;
			sun.shadowCameraFar = camera.far*2;
			sun.shadowCameraRight     =  3000;
			sun.shadowCameraLeft      = -3000;
			sun.shadowCameraTop       =  3000;
			sun.shadowCameraBottom    = -3000;
			sun.shadowBias = 0.0001;
			sun.shadowDarkness = 0.7;
			sun.shadowMapWidth = 2048;
			sun.shadowMapHeight = 2048;
		}
		scene.add( sun );

		// TRACK
		var path = this.prepare(quality);
		var trackMesh = this.buildScenery(ctx, scene, quality, path);

		// RACE
		ctx.scene = scene;
		this.buildRace(ctx, quality, scene, path, trackMesh);

		// CAMERA
		ctx.components.cameraChase = new racer.CameraChase({
			target: ctx.race.player.mesh,
			camera: camera,
			cameraCube: ctx.manager.get("sky").camera,
			yoffset: 8.0,
			zoffset: 10.0,
			viewOffset: 10.0
		});

		var self = this;

		ctx.manager.add("game", scene, camera, function(delta, renderer)
		{
			var o = this.objects, ship = o.race.player.ship;

			o.race.update(delta);
			if(ctx.onFrame) ctx.onFrame(Math.min(delta, 50) / 16.6);
			self.animate(Math.min(delta, 50) / 16.6, o.race);
			// Knocked out of a race with friends: watch the leader
			if(o.race.link && o.race.player.out && o.race.standings[0]) o.components.cameraChase.targetObject = o.race.standings[0].mesh;
			o.components.cameraChase.focus = o.race.focus;
			o.components.cameraChase.update(Math.min(delta, 50) / 16.6, ship.getSpeedRatio(), Math.min(1, ship.burst / 3));
			o.composers.game.render(delta / 16.6);

			if(o.hud) o.hud.update(
				ship.getRealSpeed(100),
				ship.getRealSpeedRatio(),
				ship.getShield(100),
				ship.getShieldRatio(),
				Math.min(delta, 50) / 16.6
			);
			o.extras.vignetteColor.setHex(ship.getShieldRatio() < 0.2 ? 0x992020 : self.vignette);
		},
		{
			race: ctx.race,
			components: ctx.components,
			composers: ctx.composers,
			extras: ctx.extras,
			hud: ctx.hud
		});
	},

	/** Ship material in the paint of `texture`. */
	shipMaterial: function(quality, texture)
	{
		if(quality < 2) return new THREE.MeshBasicMaterial({map: texture});

		return racer.Utils.createNormalMaterial({
			diffuse: texture,
			specular: this.lib.get("textures", "ship.scout.specular"),
			normal: this.lib.get("textures", "ship.scout.normal"),
			ambient: 0x444444,
			shininess: 42,
			metal: true,
			perPixel: false
		});
	},

	/** Builds a ship with its engine, trail, shield bubble and physics. look: {kind, skin, trail, levels}. */
	buildShip: function(ctx, quality, scene, look, rival)
	{
		var trailColor = look.trail;
		var built = racer.HullBuilder.build(look.kind, racer.Skins.ships[look.skin].color, racer.Ships.tier(look.levels), quality,
			function(geometry, material, parent) { return ctx.createMesh(parent || scene, geometry, 0, 0, 0, material); },
			look.kind != 'ferro' ? null : {
				geometry: this.lib.get("geometries", "ship.scout"),
				material: this.shipMaterial(quality, racer.Skins.texture(look.skin, this.lib.get("textures", "ship.scout.diffuse")))
			});
		var mesh = built.mesh;

		var flame = new THREE.MeshBasicMaterial({
			map: this.lib.get("textures", "booster.diffuse"),
			color: rival ? trailColor : 0xffffff,
			transparent: true
		});
		var booster = ctx.createMesh(mesh, this.lib.get("geometries", "booster"), 0, 1.09, -3.4, flame);
		booster.depthWrite = false;

		var sprite = new THREE.Sprite({
			map: this.lib.get("textures", "booster.sprite"),
			blending: THREE.AdditiveBlending,
			useScreenCoordinates: false,
			color: rival ? trailColor : 0xffffff
		});
		var glow = rival ? 0.012 : 0.02;
		sprite.scale.set(glow, glow, glow);
		sprite.mergeWith3D = false;
		booster.add(sprite);

		// Only the player's engine lights the track: every light slows down all materials
		var light = {intensity: 0};
		if(!rival && quality > 0)
		{
			light = new THREE.PointLight(0x00a2ff, 4.0, 60);
			light.position.set(0, 1.09, -3.6);
			mesh.add(light);
		}

		var ship = new racer.ShipControls(ctx, {rival: rival});
		ship.collisionMap = this.collisionMap;
		ship.collisionPixelRatio = this.pixelRatio;
		ship.heightMap = this.heightMap;
		ship.heightPixelRatio = this.pixelRatio;
		ship.heightBias = 4.0;
		ship.heightScale = 10.0;
		ship.control(mesh);
		ctx.tweakShipControls(ship);

		var bubble = racer.glowMesh(new THREE.SphereGeometry(5.8, 16, 12), 0x50d0ff, 0.28);
		bubble.position.y = -90000;
		scene.add(bubble);

		var aura = racer.glowMesh(mesh.geometry, 0x9fd0ff, 0.5);
		aura.scale.set(1.12, 1.12, 1.12);
		aura.visible = false;
		scene.add(aura);

		return {
			kind: look.kind,
			levels: look.levels,
			ship: ship,
			mesh: mesh,
			parts: built.parts,
			aura: aura,
			bubble: bubble,
			trail: new racer.Trail(scene, trailColor),
			effects: new racer.ShipEffects({
				scene: scene,
				shipControls: ship,
				booster: booster,
				boosterSprite: sprite,
				boosterLight: light,
				useParticles: !rival && quality > 2,
				textureCloud: this.lib.get("textures", "cloud"),
				textureSpark: this.lib.get("textures", "spark")
			})
		};
	},

	buildRace: function(ctx, quality, scene, path, trackMesh)
	{
		var living = new racer.LivingTrack(scene, path, trackMesh, this.collisionMap, this.features);
		this.decorate(scene, path, living);

		var ghostMesh = null;
		if(ctx.mode == 'trial')
		{
			ghostMesh = racer.glowMesh(this.lib.get("geometries", "ship.scout"), 0x3cc8ff, 0.3);
			ghostMesh.position.y = -90000;
		}

		var sparks = new racer.Particles({
			randomness: new THREE.Vector3(1.3, 1.1, 1.3),
			spawnRadius: new THREE.Vector3(2, 1.5, 2),
			color: 0xffa020,
			color2: 0xffffff,
			texture: this.lib.get("textures", "spark"),
			size: 3.5,
			life: 45,
			max: 300
		});
		scene.add(sparks.system);

		var race = ctx.race = new racer.Race(ctx, {
			mode: ctx.mode,
			sprint: ctx.sprint,
			boss: ctx.mode == 'boss',
			track: this,
			scene: scene,
			path: path,
			living: living,
			hud: ctx.hud,
			panel: ctx.panel,
			ghostMesh: ghostMesh,
			sparks: sparks,
			onEnd: function(result) { ctx.displayScore(result); }
		});

		function css(skin) { return '#' + ('000000' + (skin.marker || skin.color).toString(16)).slice(-6); }

		if(ctx.roster)
		{
			// The same list, in the same order, on every screen. Standard ships, own powers.
			var link = new racer.Link(ctx.net, race), bots = 0;
			link.round = ctx.roster.round;
			for(var n = 0; n < ctx.roster.length; n++)
			{
				var one = ctx.roster[n], self = one.owner == ctx.net.id && one.human, paintjob = racer.Skins.ships[one.skin];
				var built = this.buildShip(ctx, quality, scene, {
					kind: one.ship, skin: one.skin, levels: racer.Ships.even(),
					trail: one.human ? racer.Skins.trails[one.trail].color : paintjob.marker || paintjob.color
				}, !self);
				built.owner = one.owner;
				built.remote = !self;
				race.add(self ? 'You' : one.name, css(paintjob), built, one.human ? undefined : racer.Race.SKILLS[bots++] - 0.06);
			}
		}
		else
		{
			var skins = racer.Skins.ships, mine = ctx.levels || racer.Ships.even();
			race.add('You', css(skins[ctx.skin]), this.buildShip(ctx, quality, scene, {kind: ctx.ship, skin: ctx.skin, trail: racer.Skins.trails[ctx.trail].color, levels: mine}, false));

			if(ctx.mode != 'trial')
			{
				// Every rival flies its own kind of ship, upgraded about as far as the player's
				var paint = skins.map(function(s, i) { return i; }).filter(function(i) { return i != ctx.skin; });
				var kinds = ['surge', 'titan', 'phantom', 'magnet', 'ferro'], average = racer.Ships.total(mine) / 5;
				for(var i = 0; i < racer.Race.NAMES.length; i++)
				{
					var k = paint[i % paint.length], levels = racer.Ships.even();
					for(var stat in levels) levels[stat] = Math.max(0, Math.min(racer.Ships.MAX, Math.round(average + (i == 0 ? 0.6 : i > 2 ? -0.6 : 0))));
					race.add(racer.Race.NAMES[i], css(skins[k]), this.buildShip(ctx, quality, scene, {kind: kinds[i], skin: k, trail: skins[k].marker || skins[k].color, levels: levels}, true),
						ctx.sprint ? 0.76 + (4 - i) * 0.03 : racer.Race.SKILLS[i]);
				}
			}
		}

		// Last, so it draws over the solid scenery
		if(ghostMesh) scene.add(ghostMesh);
	}
};
