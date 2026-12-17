var racer = racer || {};
racer.tracks = racer.tracks || {};

/** A neon city at night. Everything here is made in code: it loads no files of its own. */
racer.tracks.Nightfall = racer.GeneratedTrack.extend({

	title: "Nightfall",
	light: {ambient: 0x9090c8, sun: 0xb8c4ff, power: 0.8, from: [2600, 2600, -3200]},
	vignette: 0x6a3fd0,
	edges: [0xe03cff, 0x28d8ff], // left, right
	accent: '#e03cff',

	points: [
		[-1300,2350,420],[0,2390,420],[1300,2300,440],[2250,1850,520],[2300,1080,640],[1600,720,740],[950,1150,760],[250,1450,700],
		[-350,1050,600],[-150,400,480],[650,180,390],[1600,60,320],[2350,-420,320],[2420,-1350,400],[1950,-2050,480],[1250,-2250,540],
		[650,-2150,580],[330,-1800,640],[430,-1300,720],[480,-880,770],[130,-570,780],[-230,-880,740],[-170,-1300,680],[-70,-1800,610],
		[-390,-2150,560],[-1100,-2250,480],[-1950,-2050,380],[-2400,-1300,320],[-1950,-600,330],[-1250,-100,400],[-1150,650,500],
		[-1800,950,560],[-2420,1350,520],[-2200,2080,450]
	],

	// Places are in path points (0..1050) and units left of the middle
	pads: [
		{s: 112, lat: 0}, {s: 205, lat: -18}, {s: 330, lat: 0}, {s: 458, lat: 18}, {s: 512, lat: 0}, {s: 594, lat: 0},
		{s: 672, lat: 0}, {s: 762, lat: -15}, {s: 845, lat: 15}, {s: 915, lat: 0}, {s: 1025, lat: 0}
	],

	features: {
		items: [45, 150, 285, 430, 535, 695, 825, 980],
		strips: [
			{from: 222, to: 238, lat: 24},
			{from: 345, to: 361, lat: -24},
			{from: 736, to: 752, lat: 24},
			{from: 928, to: 944, lat: -24}
		],
		sections: [
			{from: 68, to: 93, side: 1},
			{from: 380, to: 405, side: -1},
			{from: 782, to: 807, side: 1},
			{from: 862, to: 887, side: -1}
		],
		bridge: {from: 568, to: 718, side: 'right'}
	},

	buildMaterials: function(quality)
	{
		var dice = this.dice(77);
		var base = quality < 2 ? 62 : 36; // the lit materials brighten it again

		// The texture runs round the cross-section (TrackBuilder.LOOP): wall, road, wall, then the underside
		this.materials.track = this.surface(quality, this.canvas(1024, 1024, function(c, w, h)
		{
			var i, y, road0 = w * 0.104, road1 = w * 0.46;
			c.fillStyle = '#171a2c';
			c.fillRect(0, 0, w, h);

			// Underside ribs
			c.fillStyle = '#0d0f1c';
			for(y = 0; y < h; y += 128) c.fillRect(w * 0.54, y, w * 0.46, 64);

			// Road plates
			for(y = 0; y < h; y += 128)
			for(i = 0; i < 4; i++)
			{
				var tone = base + Math.floor(dice() * 26), pw = (road1 - road0) / 4;
				c.fillStyle = 'rgb(' + tone + ',' + (tone + 6) + ',' + (tone + 42) + ')';
				c.fillRect(road0 + i * pw + 2, y + 2, pw - 4, 124);
				c.fillStyle = 'rgba(190,205,255,0.35)';
				c.fillRect(road0 + i * pw + 2, y + 2, pw - 4, 3);
			}

			// Walls
			c.fillStyle = quality < 2 ? '#2b2f52' : '#1c2040';
			c.fillRect(w * 0.066, 0, w * 0.038, h);
			c.fillRect(w * 0.46, 0, w * 0.038, h);
			c.fillStyle = '#e03cff';
			c.fillRect(road0 - 6, 0, 11, h);
			c.fillStyle = '#28d8ff';
			c.fillRect(road1 - 4, 0, 11, h);

			// Centre arrows
			var mid = (road0 + road1) / 2;
			c.strokeStyle = '#a9bcff';
			c.lineWidth = 11;
			for(y = 60; y < h; y += 256)
			{
				c.beginPath();
				c.moveTo(mid - 34, y);
				c.lineTo(mid, y - 34);
				c.lineTo(mid + 34, y);
				c.stroke();
			}
		}), '#2c3048', 0x707098);

		// Two kinds of tower: lit windows in warm or cool light
		function tower(tint)
		{
			return function(c, w, h)
			{
				c.fillStyle = '#0b0d1a';
				c.fillRect(0, 0, w, h);
				for(var y = 4; y < h; y += 16)
				for(var x = 4; x < w; x += 16)
				{
					var lit = dice();
					if(lit < 0.42) continue;
					c.globalAlpha = lit < 0.7 ? 0.45 : 1;
					c.fillStyle = tint[Math.floor(dice() * tint.length)];
					c.fillRect(x, y, 9, 10);
				}
				c.globalAlpha = 1;
				c.fillStyle = '#1a1d34';
				for(x = 0; x < w; x += 64) c.fillRect(x, 0, 4, h);
			};
		}
		this.materials.warm = this.surface(quality, this.canvas(512, 512, tower(['#ffc36b', '#ff8f5a', '#ffe2a8'])), '#404868', 0xffffff);
		this.materials.cool = this.surface(quality, this.canvas(512, 512, tower(['#6fd0ff', '#8f9bff', '#d7e6ff'])), '#404868', 0xffffff);
	},

	/** Stars, a violet nebula, a moon and the glow of the city below. */
	buildSky: function(quality)
	{
		var moon = [0.55, 0.36, -0.75], ml = Math.sqrt(moon[0] * moon[0] + moon[1] * moon[1] + moon[2] * moon[2]);

		return this.cube(quality, 4242, function(a, b, e, noise, hash)
		{
			var up = Math.max(0, b), low = Math.exp(-Math.abs(b + 0.04) * 6);
			var r = 18 + 110 * low, g = 16 + 46 * low, bl = 44 + 100 * low - 14 * up;

			var cloud = noise(a * 3 + 9, b * 3 + 9, e * 3 + 9) * 0.6 + noise(a * 7, b * 7, e * 7) * 0.4;
			cloud = Math.max(0, cloud - 0.45) * 2.2 * (b > -0.2 ? 1 : 0.3);
			r += 105 * cloud; g += 34 * cloud; bl += 125 * cloud;

			var star = hash(Math.floor(a * 190), Math.floor(b * 190), Math.floor(e * 190));
			if(star > 0.9962 && b > -0.05)
			{
				var shine = 90 + 165 * (star - 0.9962) / 0.0038;
				r += shine; g += shine; bl += shine;
			}

			var m = (a * moon[0] + b * moon[1] + e * moon[2]) / ml;
			if(m > 0.9935)
			{
				var face = 185 + 60 * noise(a * 34, b * 34, e * 34);
				r = face; g = face * 0.94; bl = face * 1.05;
			}
			else if(m > 0.9)
			{
				var halo = Math.pow((m - 0.9) / 0.0935, 3) * 95;
				r += halo * 0.8; g += halo * 0.75; bl += halo;
			}

			// City haze below the horizon
			if(b < 0)
			{
				var haze = Math.min(1, -b * 2.2), glow = noise(a * 16, b * 16, e * 16);
				r = r * (1 - haze) + (34 + 60 * glow) * haze;
				g = g * (1 - haze) + (14 + 22 * glow) * haze;
				bl = bl * (1 - haze) + (62 + 70 * glow) * haze;
			}

			return [r, g, bl];
		});
	},

	buildScenery: function(ctx, scene, quality, path)
	{
		var mesh = ctx.createMesh(scene, this.builder.model(path), 0, 0, 0, this.materials.track);

		this.buildCity(ctx, scene, path);
		this.buildStart(scene, path);
		this.buildPads(scene, path);

		return mesh;
	},

	buildCity: function(ctx, scene, path)
	{
		var dice = this.dice(1234), warm = new THREE.Geometry(), cool = new THREE.Geometry(), crowns = [], placed = 0, i;

		for(var tries = 0; placed < 95 && tries < 3000; tries++)
		{
			var x = (dice() - 0.5) * 7200, z = (dice() - 0.5) * 7200, radius = 70 + dice() * 95, near = 1e9;
			for(i = 0; i < path.length; i += 4)
				near = Math.min(near, (path.x[i] - x) * (path.x[i] - x) + (path.z[i] - z) * (path.z[i] - z));
			near = Math.sqrt(near);
			if(near < radius + 75) continue;

			// Keep the way clear where the bridge opens
			if(x > -700 && x < 950 && z > -2500 && z < -1850) continue;

			var top = 260 + dice() * (near < 500 ? 900 : 1300), bottom = -900;
			var g = new THREE.CylinderGeometry(radius * (0.6 + dice() * 0.4), radius, top - bottom, dice() < 0.5 ? 4 : 6, 1, false);

			// Same window size on every tower
			var uvs = g.faceVertexUvs[0];
			for(i = 0; i < uvs.length; i++)
			for(var j = 0; j < uvs[i].length; j++) { uvs[i][j].u *= Math.max(2, Math.round(radius / 22)); uvs[i][j].v *= (top - bottom) / 320; }

			var m = new THREE.Mesh(g);
			m.position.set(x, (top + bottom) / 2, z);
			m.rotation.y = dice() * Math.PI;
			THREE.GeometryUtils.merge(dice() < 0.5 ? warm : cool, m);
			if(dice() < 0.45) crowns.push([x, top, z, radius * 0.8]);
			placed++;
		}
		ctx.createMesh(scene, warm, 0, 0, 0, this.materials.warm);
		ctx.createMesh(scene, cool, 0, 0, 0, this.materials.cool);

		var colors = [0xff3cc8, 0x28d8ff, 0x9a5cff];
		for(i = 0; i < crowns.length; i++)
		{
			var ring = racer.glowMesh(new THREE.TorusGeometry(crowns[i][3], 4, 4, 6), colors[i % 3], 0.9);
			ring.position.set(crowns[i][0], crowns[i][1] + 14, crowns[i][2]);
			ring.rotation.x = Math.PI / 2;
			scene.add(ring);
		}

		// Arches to fly through
		var arches = [35, 128, 250, 365, 478, 648, 830, 958];
		for(i = 0; i < arches.length; i++)
		{
			var p = path.at(arches[i], 0);
			var arch = racer.glowMesh(new THREE.TorusGeometry(66, 2.2, 4, 6), colors[i % 3], 0.9);
			arch.position.set(p.x, p.y + 12, p.z);
			arch.rotation.y = p.heading;
			scene.add(arch);
		}
	}
});
