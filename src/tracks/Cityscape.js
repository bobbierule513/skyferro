var racer = racer || {};
racer.tracks = racer.tracks || {};

racer.tracks.Cityscape = racer.Track.extend({

	title: "Cityscape",
	light: {ambient: 0xbbbbbb, sun: 0xffffff, power: 1.5, from: [-4000, 1200, 1800], shadows: true},

	features: {
		items: [110, 235, 420, 545, 735, 915, 1160],
		strips: [
			{from: 318, to: 334, lat: -24},
			{from: 606, to: 622, lat: 24},
			{from: 850, to: 866, lat: -24},
			{from: 1065, to: 1081, lat: 24}
		],
		sections: [
			{from: 160, to: 185, side: 1},
			{from: 465, to: 490, side: -1},
			{from: 690, to: 715, side: 1},
			{from: 1120, to: 1145, side: -1}
		],
		bridge: {from: 52, to: 304, side: 'right'}
	},

	load: function(opts, quality)
	{
		var list = this.commonAssets(quality), high = quality >= 2;
		var dir = high ? "textures.full/" : "textures/", track = dir + "tracks/cityscape/";

		var painted = {
			'track.cityscape': track,
			'track.cityscape.scrapers1': track + "scrapers1/",
			'track.cityscape.scrapers2': track + "scrapers2/",
			'track.cityscape.start': track + "start/",
			'bonus.base': dir + "bonus/base/"
		};
		for(var name in painted)
		{
			list.textures[name + '.diffuse'] = painted[name] + "diffuse.jpg";
			if(!high) continue;
			list.textures[name + '.specular'] = painted[name] + "specular.jpg";
			list.textures[name + '.normal'] = painted[name] + "normal.jpg";
		}
		list.textures['track.cityscape.start.banner'] = track + "start/start.jpg";

		list.texturesCube = {'skybox.dawnclouds': dir + "skybox/dawnclouds/%1.jpg"};

		var shapes = "geometries/tracks/cityscape/";
		list.geometries['bonus.base'] = "geometries/bonus/base/base.js";
		list.geometries['track.cityscape'] = shapes + "track.js";
		list.geometries['track.cityscape.scrapers1'] = shapes + "scrapers1.js";
		list.geometries['track.cityscape.scrapers2'] = shapes + "scrapers2.js";
		list.geometries['track.cityscape.start'] = shapes + "start.js";
		list.geometries['track.cityscape.start.banner'] = shapes + "startbanner.js";
		list.geometries['track.cityscape.bonus.speed'] = shapes + "bonus/speed.js";

		list.analysers = {
			'track.cityscape.collision': track + "collision.png",
			'track.cityscape.height': track + "height.png"
		};

		this.lib = new racer.Loader(opts);
		this.lib.load(list);
	},

	buildMaterials: function(quality)
	{
		// desktop + quality low
		// OR
		// mobile + quality low or mid
		if(quality < 2) // LOW
		{
			this.materials.track = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.diffuse"),
				ambient: 0xcccccc
			});

			this.materials.bonusBase = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "bonus.base.diffuse"),
				ambient: 0xcccccc
			});

			this.materials.bonusSpeed = new THREE.MeshBasicMaterial({
				color: 0x0096ff
			});

			this.materials.scrapers1 = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.scrapers1.diffuse"),
				ambient: 0xcccccc
			});

			this.materials.scrapers2 = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.scrapers2.diffuse"),
				ambient: 0xcccccc
			});

			this.materials.start = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.start.diffuse"),
				ambient: 0xcccccc
			});

			this.materials.startBanner = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.start.banner"),
				transparent: false
			});
		}
		// desktop + quality mid or high
		// OR
		// mobile + quality high
		else // HIGH
		{
			this.materials.track = racer.Utils.createNormalMaterial({
				diffuse: this.lib.get("textures", "track.cityscape.diffuse"),
				specular: this.lib.get("textures", "track.cityscape.specular"),
				normal: this.lib.get("textures", "track.cityscape.normal"),
				ambient: 0xffffff,
				shininess: 42,
				metal: true,
				perPixel: true
			});

			this.materials.bonusBase = racer.Utils.createNormalMaterial({
				diffuse: this.lib.get("textures", "bonus.base.diffuse"),
				specular: this.lib.get("textures", "bonus.base.specular"),
				normal: this.lib.get("textures", "bonus.base.normal"),
				normalScale: 3.0,
				ambient: 0x444444,
				shininess: 42,
				metal: false,
				perPixel: false
			});

			this.materials.bonusSpeed = new THREE.MeshBasicMaterial({
				color: 0x0096ff
			});

			this.materials.scrapers1 = racer.Utils.createNormalMaterial({
				diffuse: this.lib.get("textures", "track.cityscape.scrapers1.diffuse"),
				specular: this.lib.get("textures", "track.cityscape.scrapers1.specular"),
				normal: this.lib.get("textures", "track.cityscape.scrapers1.normal"),
				cube: this.lib.get("texturesCube", "skybox.dawnclouds"),
				reflectivity: 0.8,
				ambient: 0x444444,
				shininess: 42,
				metal: false,
				perPixel: false
			});

			this.materials.scrapers2 = racer.Utils.createNormalMaterial({
				diffuse: this.lib.get("textures", "track.cityscape.scrapers2.diffuse"),
				specular: this.lib.get("textures", "track.cityscape.scrapers2.specular"),
				normal: this.lib.get("textures", "track.cityscape.scrapers2.normal"),
				cube: this.lib.get("texturesCube", "skybox.dawnclouds"),
				reflectivity: 0.8,
				ambient: 0x000000,
				shininess: 42,
				metal: false,
				perPixel: false
			});

			this.materials.start = racer.Utils.createNormalMaterial({
				diffuse: this.lib.get("textures", "track.cityscape.start.diffuse"),
				specular: this.lib.get("textures", "track.cityscape.start.specular"),
				normal: this.lib.get("textures", "track.cityscape.start.normal"),
				ambient: 0xaaaaaa,
				shininess: 42,
				metal: false,
				perPixel: false
			});

			this.materials.startBanner = new THREE.MeshBasicMaterial({
				map: this.lib.get("textures", "track.cityscape.start.banner"),
				transparent: false
			});
		}
	},

	buildSky: function()
	{
		return this.lib.get("texturesCube", "skybox.dawnclouds");
	},

	prepare: function()
	{
		this.collisionMap = this.lib.get("analysers", "track.cityscape.collision");
		this.heightMap = this.lib.get("analysers", "track.cityscape.height");
		return new racer.TrackPath(racer.tracks.CityscapePath, this.heightMap);
	},

	buildScenery: function(ctx, scene)
	{
		var track = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape"), 0, -5, 0, this.materials.track);
		var bonusBase = ctx.createMesh(scene, this.lib.get("geometries", "bonus.base"), 0, -5, 0, this.materials.bonusBase);
		var bonusSpeed = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape.bonus.speed"), 0, -5, 0, this.materials.bonusSpeed);
		bonusSpeed.receiveShadow = false;
		var scrapers1 = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape.scrapers1"), 0, 0, 0, this.materials.scrapers1);
		var scrapers2 = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape.scrapers2"), 0, 0, 0, this.materials.scrapers2);
		var start = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape.start"), 0, -5, 0, this.materials.start);
		var startbanner = ctx.createMesh(scene, this.lib.get("geometries", "track.cityscape.start.banner"), 0, -5, 0, this.materials.startBanner);
		startbanner.doubleSided = true;

		return track;
	}
});
