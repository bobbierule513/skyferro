var racer = racer || {};
racer.tracks = racer.tracks || {};

/** Up the side of a live volcano, through the crater and back down. Made entirely in code. */
racer.tracks.Caldera = racer.GeneratedTrack.extend({

	title: "Caldera",
	light: {ambient: 0xa08070, sun: 0xffb070, power: 0.9, from: [-2600, 2200, 2400]},
	vignette: 0xb4481c,
	edges: [0xff5a1e, 0xffc83c],
	accent: '#ff7a2a',

	points: [
		[-900,2330,241],[0,2440,282],[900,2390,240],[1660,2250,240],[2110,1860,240],[1850,1420,295],[1200,1450,416],[500,1660,454],
		[-150,1700,461],[-750,1480,473],[-1180,1020,497],[-1390,450,521],[-1370,-100,543],[-1150,-600,561],[-750,-950,582],[-275,-1090,602],
		[182,-1022,623],[537,-785,643],[738,-450,663],[771,-96,684],[680,200,699],[470,420,717],[170,480,745],[-60,300,791],
		[0,0,860],[60,-300,791],[-170,-480,745],[-470,-420,717],[-680,-200,699],[-771,96,684],[-738,450,663],[-537,785,643],
		[-182,1022,623],[275,1091,602],[753,960,579],[1154,620,558],[1390,200,535],[1480,-130,515],[1760,-450,433],[2160,-350,335],
		[2496,-300,240],[2744,-650,240],[2496,-1010,240],[2160,-950,286],[1760,-850,398],[1480,-1170,415],[1150,-1520,440],[568,-1760,495],
		[-123,-1850,433],[-864,-1760,356],[-1515,-1400,409],[-1960,-800,445],[-2160,0,363],[-2130,800,291],[-1700,1700,313]
	],

	// Places are in path points (0..1163) and units left of the middle
	pads: [
		{s: 32, lat: 0}, {s: 190, lat: 16}, {s: 288, lat: -16}, {s: 392, lat: 0}, {s: 522, lat: 0}, {s: 604, lat: 16},
		{s: 686, lat: -16}, {s: 786, lat: 0}, {s: 896, lat: 16}, {s: 966, lat: 0}, {s: 1066, lat: -16}
	],

	features: {
		items: [98, 272, 372, 548, 672, 802, 942, 1050, 1142],
		strips: [
			{from: 206, to: 222, lat: 24},
			{from: 434, to: 450, lat: -24},
			{from: 866, to: 882, lat: 24},
			{from: 1092, to: 1108, lat: -24}
		],
		sections: [
			{from: 50, to: 75, side: 1},
			{from: 234, to: 259, side: -1},
			{from: 632, to: 657, side: 1},
			{from: 992, to: 1017, side: -1}
		],
		bridge: {from: 726, to: 856, side: 'left'},
		vents: [
			{s: 154, lat: -14, at: 0}, {s: 166, lat: 14, at: 0.5},
			{s: 310, lat: 20, at: 0.1}, {s: 318, lat: -4, at: 0.45}, {s: 326, lat: -26, at: 0.8},
			{s: 408, lat: 14, at: 0.3}, {s: 420, lat: -14, at: 0.8},
			{s: 572, lat: -12, at: 0.2}, {s: 584, lat: 14, at: 0.6},
			{s: 910, lat: -18, at: 0}, {s: 922, lat: 12, at: 0.4},
			{s: 1034, lat: 0, at: 0.7},
			{s: 1122, lat: 18, at: 0.25}, {s: 1130, lat: -14, at: 0.75}
		]
	},

	SEA: -40,

	/** Rock broken into plates by cracks. Tiles without a seam. paint(edge, plate) returns [r, g, b]. */
	cracks: function(size, cells, seed, paint)
	{
		var dice = this.dice(seed), px = [], i, j, self = this;
		for(i = 0; i < cells * cells; i++) px.push([dice(), dice(), dice()]);

		return this.canvas(size, size, function(c)
		{
			var image = c.createImageData(size, size), d = image.data, k = 0;
			for(var y = 0; y < size; y++)
			for(var x = 0; x < size; x++, k += 4)
			{
				var u = x / size * cells, v = y / size * cells, cu = Math.floor(u), cv = Math.floor(v), f1 = 9, f2 = 9, plate = 0;
				for(j = -1; j <= 1; j++)
				for(i = -1; i <= 1; i++)
				{
					var p = px[((cv + j + cells) % cells) * cells + (cu + i + cells) % cells];
					var dx = cu + i + p[0] - u, dy = cv + j + p[1] - v, q = Math.sqrt(dx * dx + dy * dy);
					if(q < f1) { f2 = f1; f1 = q; plate = p[2]; }
					else if(q < f2) f2 = q;
				}
				var rgb = paint(f2 - f1, plate);
				d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 255;
			}
			c.putImageData(image, 0, 0);
		});
	},

	buildMaterials: function(quality)
	{
		var dice = this.dice(51), base = quality < 2 ? 70 : 44, size = quality < 2 ? 256 : 512;

		// The texture runs round the cross-section (TrackBuilder.LOOP): wall, road, wall, then the underside
		this.materials.track = this.surface(quality, this.canvas(1024, 1024, function(c, w, h)
		{
			var i, y, road0 = w * 0.104, road1 = w * 0.46, pw = (road1 - road0) / 3;
			c.fillStyle = '#1c1614';
			c.fillRect(0, 0, w, h);
			c.fillStyle = '#0f0b0a';
			for(y = 0; y < h; y += 128) c.fillRect(w * 0.54, y, w * 0.46, 64);

			// Scorched steel plates, staggered like brickwork, with bolts
			for(i = 0; i < 3; i++)
			for(y = -128; y < h; y += 256)
			{
				var tone = base + Math.floor(dice() * 24), top = y + (i % 2 ? 128 : 0), x = road0 + i * pw;
				c.fillStyle = 'rgb(' + (tone + 12) + ',' + (tone + 2) + ',' + (tone - 6) + ')';
				c.fillRect(x + 2, top + 2, pw - 4, 252);
				c.fillStyle = 'rgba(255,190,140,0.28)';
				c.fillRect(x + 2, top + 2, pw - 4, 4);
				c.fillStyle = 'rgba(0,0,0,0.5)';
				for(var bx = 0; bx < 2; bx++) for(var by = 0; by < 2; by++) c.fillRect(x + 12 + bx * (pw - 34), top + 16 + by * 214, 10, 10);
			}

			c.fillStyle = quality < 2 ? '#42302a' : '#2a1c18';
			c.fillRect(w * 0.066, 0, w * 0.038, h);
			c.fillRect(w * 0.46, 0, w * 0.038, h);

			// Hazard stripes along both sides
			for(y = 0; y < h; y += 64)
			{
				c.fillStyle = y % 128 ? '#20150f' : '#ffab2e';
				c.fillRect(road0 - 4, y, 13, 64);
				c.fillRect(road1 - 9, y, 13, 64);
			}

			var mid = (road0 + road1) / 2;
			c.strokeStyle = '#ffb45a';
			c.lineWidth = 11;
			for(y = 60; y < h; y += 256)
			{
				c.beginPath();
				c.moveTo(mid - 34, y);
				c.lineTo(mid, y - 34);
				c.lineTo(mid + 34, y);
				c.stroke();
			}
		}), '#30241c', 0x786050);

		// The ground glows by itself, so these ignore the lights; shading is baked in when it is built
		this.rock = this.cracks(size, 7, 11, function(edge, plate)
		{
			var hot = plate > 0.45 ? Math.max(0, 1 - edge / 0.1) : 0, stone = 62 + plate * 46;
			hot = hot * hot;
			return [stone + hot * 230, stone * 0.8 + hot * 95, stone * 0.74 + hot * 12];
		});
		this.lava = this.cracks(size, 6, 23, function(edge, plate)
		{
			var hot = Math.max(0, 1 - edge / 0.34);
			hot = Math.pow(hot, 1.9);
			return [74 + plate * 62 + hot * 180, 14 + plate * 16 + hot * 128, 6 + hot * 34];
		});
		this.flow = this.lava.clone ? this.lava.clone() : this.lava; // rivers move faster than the sea
		this.flow.needsUpdate = true;

		this.materials.rock = new THREE.MeshBasicMaterial({map: this.rock, vertexColors: THREE.VertexColors});
		this.materials.sea = new THREE.MeshBasicMaterial({map: this.lava});
		this.materials.river = new THREE.MeshBasicMaterial({map: this.flow});
	},

	/** Rolling ash lit from below, with other volcanoes on the skyline. */
	buildSky: function(quality)
	{
		return this.cube(quality, 909, function(a, b, e, noise)
		{
			var low = Math.exp(-Math.max(0, b) * 5.5), ash = noise(a * 3 + 5, b * 6 + 5, e * 3 + 5) * 0.55 + noise(a * 8, b * 14, e * 8) * 0.3 + noise(a * 19, b * 30, e * 19) * 0.15;
			var lit = Math.max(0, ash - 0.4) * 1.9;

			var r = 26 + 190 * low + 150 * lit * (0.35 + low);
			var g = 15 + 74 * low + 52 * lit * (0.35 + low);
			var bl = 20 + 26 * low + 16 * lit;

			// Mountains, by compass direction
			var flat = Math.sqrt(a * a + e * e) || 1, ca = a / flat, ce = e / flat;
			var ridge = 0.02 + 0.13 * Math.pow(noise(ca * 3 + 20, 1, ce * 3 + 20), 1.5) + 0.035 * noise(ca * 11 + 20, 2, ce * 11 + 20);
			if(b < ridge)
			{
				var rim = Math.max(0, 1 - (ridge - b) * 70), vein = noise(ca * 40, b * 14, ce * 40);
				vein = vein > 0.74 ? (vein - 0.74) * 4 : 0;
				r = 34 + 90 * rim + 200 * vein; g = 14 + 30 * rim + 70 * vein; bl = 14 + 8 * rim;
			}
			if(b < 0)
			{
				// Glare off the lava sea
				var glare = Math.min(1, -b * 9), n = noise(a * 22, b * 22, e * 22);
				r = r * (1 - glare) + (150 + 70 * n) * glare;
				g = g * (1 - glare) + (44 + 44 * n) * glare;
				bl = bl * (1 - glare) + 14 * glare;
			}
			return [r, g, bl];
		});
	},

	/** Height of the mountain itself at a distance from its middle. */
	cone: function(r)
	{
		var up = Math.max(0, 1 - r / 2500), h = 170 + 620 * Math.pow(up, 0.9);
		if(r < 520) h -= (1 - r / 520) * 420;                    // crater
		h += 60 * Math.exp(-(r - 470) * (r - 470) / 4900);       // and its rim
		if(r > 2250) h -= Math.pow((r - 2250) / 420, 1.4) * 320; // sea cliffs
		return h;
	},

	buildScenery: function(ctx, scene, quality, path)
	{
		var mesh = ctx.createMesh(scene, this.builder.model(path), 0, 0, 0, this.materials.track);
		this.buildMountain(scene, path);
		this.buildRivers(scene);
		this.buildSpires(scene, path);
		this.buildStart(scene, path);
		this.buildPads(scene, path);
		this.buildEmbers(scene, quality);
		return mesh;
	},

	/** A flat square, textured every `tile` units. */
	sheet: function(half, y, tile, parts)
	{
		var g = new THREE.Geometry(), i, j, w = parts + 1;
		for(j = 0; j <= parts; j++)
		for(i = 0; i <= parts; i++)
			g.vertices.push(new THREE.Vector3(-half + 2 * half * i / parts, y, -half + 2 * half * j / parts));

		function uv(n) { return new THREE.UV(g.vertices[n].x / tile, g.vertices[n].z / tile); }
		for(j = 0; j < parts; j++)
		for(i = 0; i < parts; i++)
		{
			var a = j * w + i, b = a + 1, c = a + w, d = c + 1;
			g.faces.push(new THREE.Face3(a, c, b), new THREE.Face3(b, c, d));
			g.faceVertexUvs[0].push([uv(a), uv(c), uv(b)], [uv(b), uv(c), uv(d)]);
		}
		return g;
	},

	buildMountain: function(scene, path)
	{
		var dice = this.dice(7), parts = 120, half = 2900, g = this.sheet(half, 0, 520, parts), w = parts + 1, i, k;
		var bumps = [];
		for(i = 0; i < 40; i++) bumps.push([(dice() - 0.5) * 5200, (dice() - 0.5) * 5200, 150 + dice() * 260, 30 + dice() * 70]);

		var grid = this.ground = {half: half, parts: parts, y: []};
		for(i = 0; i < g.vertices.length; i++)
		{
			var v = g.vertices[i], h = this.cone(Math.sqrt(v.x * v.x + v.z * v.z)), near = 1e9, at = 0;
			for(k = 0; k < bumps.length; k++)
			{
				var b = bumps[k], q = ((v.x - b[0]) * (v.x - b[0]) + (v.z - b[1]) * (v.z - b[1])) / (b[2] * b[2]);
				if(q < 1) h += b[3] * (1 - q) * (1 - q);
			}

			// Never through the road: cut the slope down beside and under it
			for(k = 0; k < path.length; k += 3)
			{
				var d = (path.x[k] - v.x) * (path.x[k] - v.x) + (path.z[k] - v.z) * (path.z[k] - v.z);
				if(d < near) { near = d; at = k; }
			}
			near = Math.sqrt(near);
			if(near < 300)
			{
				var cut = path.h[at] - 42 + Math.max(0, near - 110) * 0.9;
				if(h > cut) h = cut;
			}
			v.y = h;
			grid.y.push(h);
		}

		// Baked light: brighter where the slope faces the glow, darker in the hollows
		var shade = [];
		for(i = 0; i < g.vertices.length; i++)
		{
			var x = i % w, z = Math.floor(i / w), y = grid.y;
			var sx = y[x < parts ? i + 1 : i] - y[x ? i - 1 : i], sz = y[z < parts ? i + w : i] - y[z ? i - w : i];
			var light = Math.max(0.3, Math.min(1.25, 0.72 + sx * 0.0042 - sz * 0.0042));
			var heat = Math.max(0, 1 - (grid.y[i] - this.SEA) / 190), c = new THREE.Color();
			c.setRGB(Math.min(1, light * (0.8 + heat * 0.5)), light * (0.68 + heat * 0.08), light * 0.62);
			shade.push(c);
		}
		for(i = 0; i < g.faces.length; i++)
		{
			var f = g.faces[i];
			f.vertexColors = [shade[f.a], shade[f.b], shade[f.c]];
		}
		g.computeFaceNormals();
		g.computeBoundingSphere();
		scene.add(new THREE.Mesh(g, this.materials.rock));

		// Lava: the sea all round, and the lake in the crater
		var sea = new THREE.Mesh(this.sheet(9000, this.SEA, 1500, 8), this.materials.sea);
		sea.geometry.computeFaceNormals();
		scene.add(sea);
		var lake = new THREE.Geometry();
		lake.vertices.push(new THREE.Vector3(0, 690, 0));
		for(i = 0; i <= 32; i++) lake.vertices.push(new THREE.Vector3(Math.sin(i / 16 * Math.PI) * 470, 690, Math.cos(i / 16 * Math.PI) * 470));
		for(i = 1; i <= 32; i++)
		{
			lake.faces.push(new THREE.Face3(0, i, i + 1));
			lake.faceVertexUvs[0].push([0, i, i + 1].map(function(n) { return new THREE.UV(lake.vertices[n].x / 420, lake.vertices[n].z / 420); }));
		}
		lake.computeFaceNormals();
		scene.add(new THREE.Mesh(lake, this.materials.sea));

		// Heat glow rising out of the crater
		for(i = 0; i < 2; i++)
		{
			var glow = racer.glowMesh(new THREE.CylinderGeometry(300 + i * 140, 250 + i * 70, 900, 24, 1, true), 0xff5a14, 0.07);
			glow.position.y = 1050;
			scene.add(glow);
		}
	},

	/** Height of the built ground at a point. */
	groundAt: function(x, z)
	{
		var g = this.ground, w = g.parts + 1, u = (x + g.half) / (2 * g.half) * g.parts, v = (z + g.half) / (2 * g.half) * g.parts;
		var i = Math.max(0, Math.min(g.parts - 1, Math.floor(u))), j = Math.max(0, Math.min(g.parts - 1, Math.floor(v)));
		u -= i; v -= j;
		var a = g.y[j * w + i], b = g.y[j * w + i + 1], c = g.y[(j + 1) * w + i], d = g.y[(j + 1) * w + i + 1];
		return u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
	},

	/** Lava running from the rim down to the sea, passing under the road on its way. */
	buildRivers: function(scene)
	{
		var starts = [0.5, 1.7, 2.9, 4.1, 5.3];
		for(var n = 0; n < starts.length; n++)
		{
			var rows = [], last = null;
			for(var r = 560; r < 2700; r += 22)
			{
				var angle = starts[n] + 0.22 * Math.sin(r / 260 + n * 2) + 0.1 * Math.sin(r / 97 + n), wide = 26 + r / 60 + 8 * Math.sin(r / 80 + n);
				var p = {x: Math.cos(angle) * r, z: Math.sin(angle) * r};
				if(last)
				{
					var dx = p.x - last.x, dz = p.z - last.z, l = Math.sqrt(dx * dx + dz * dz);
					dx /= l; dz /= l;
					var ax = p.x - dz * wide, az = p.z + dx * wide, bx = p.x + dz * wide, bz = p.z - dx * wide;
					var y = Math.max(this.groundAt(p.x, p.z), this.groundAt(ax, az), this.groundAt(bx, bz)) + 3;
					if(y < this.SEA) break;
					rows.push([new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, bz)]);
				}
				last = p;
			}
			var g = racer.TrackPath.strip(rows), uvs = g.faceVertexUvs[0];
			for(var i = 0; i < uvs.length; i++)
			for(var j = 0; j < 3; j++) { uvs[i][j].u *= 0.3; uvs[i][j].v *= 0.2; }
			var river = new THREE.Mesh(g, this.materials.river);
			river.doubleSided = true;
			scene.add(river);
		}
	},

	/** Clusters of six-sided basalt columns. */
	buildSpires: function(scene, path)
	{
		var dice = this.dice(321), all = new THREE.Geometry(), placed = 0, i;

		for(var tries = 0; placed < 46 && tries < 2000; tries++)
		{
			var x = (dice() - 0.5) * 5400, z = (dice() - 0.5) * 5400, near = 1e9;
			for(i = 0; i < path.length; i += 4)
				near = Math.min(near, (path.x[i] - x) * (path.x[i] - x) + (path.z[i] - z) * (path.z[i] - z));
			if(Math.sqrt(near) < 165 || Math.sqrt(x * x + z * z) < 600) continue;
			if(x > 1250 && x < 1650 && z > -1350 && z < 100) continue; // the bridge
			placed++;

			var foot = Math.max(this.SEA, this.groundAt(x, z)), count = 4 + Math.floor(dice() * 5), tall = 70 + dice() * 190;
			for(i = 0; i < count; i++)
			{
				var radius = 13 + dice() * 15, height = tall * (0.35 + dice() * 0.65) + 60, reach = i ? 20 + dice() * 34 : 0, turn = dice() * 6.28;
				var g = new THREE.CylinderGeometry(radius * 0.9, radius, height, 6, 1, false);
				for(var k = 0; k < g.faces.length; k++)
				{
					// Lit from below, dark at the top
					var f = g.faces[k], ids = [f.a, f.b, f.c, f.d], tint = 0.75 + 0.25 * Math.cos(k * 1.05 + turn);
					f.vertexColors = [];
					for(var c = 0; c < (f.d === undefined ? 3 : 4); c++)
					{
						var up = g.vertices[ids[c]].y > 0, color = new THREE.Color();
						color.setRGB((up ? 0.5 : 1) * tint, (up ? 0.42 : 0.5) * tint, (up ? 0.42 : 0.36) * tint);
						f.vertexColors.push(color);
					}
					var uv = g.faceVertexUvs[0][k];
					for(c = 0; c < uv.length; c++) { uv[c].u *= 0.5; uv[c].v *= height / 420; }
				}
				var m = new THREE.Mesh(g);
				m.position.set(x + Math.cos(turn) * reach, foot + height / 2 - 60, z + Math.sin(turn) * reach);
				THREE.GeometryUtils.merge(all, m);
			}
		}
		scene.add(new THREE.Mesh(all, this.materials.rock));
	},

	/** Sparks drifting up around the player. */
	buildEmbers: function(scene, quality)
	{
		this.embers = null;
		if(quality < 1) return;

		var dice = this.dice(99), g = new THREE.Geometry(), count = quality < 2 ? 160 : 380;
		for(var i = 0; i < count; i++) g.vertices.push(new THREE.Vector3(dice() * 360, dice() * 160, dice() * 360));
		g.dynamic = true;

		this.embers = new THREE.ParticleSystem(g, new THREE.ParticleBasicMaterial({
			color: 0xff8a30,
			map: this.lib.get("textures", "spark"),
			size: 2.6,
			blending: THREE.AdditiveBlending,
			transparent: true,
			depthWrite: false
		}));
		this.embers.frustumCulled = false;
		scene.add(this.embers);
	},

	animate: function(dt, race)
	{
		this.lava.offset.x = (this.lava.offset.x + 0.00035 * dt) % 1;
		this.lava.offset.y = (this.lava.offset.y + 0.0002 * dt) % 1;
		this.flow.offset.y = (this.flow.offset.y - 0.004 * dt + 1) % 1;

		if(!this.embers) return;
		var at = race.player.ship.dummy.position, v = this.embers.geometry.vertices;
		if(at.y < -5000) return;

		// A box of sparks that follows the ship: one that leaves on one side comes back on the other
		function wrap(value, middle, size) { return middle + ((value - middle + size * 1.5) % size + size) % size - size / 2; }
		for(var i = 0; i < v.length; i++)
		{
			v[i].x = wrap(v[i].x + Math.sin(i + v[i].y * 0.05) * 0.2 * dt, at.x, 360);
			v[i].y = wrap(v[i].y + (0.25 + (i % 7) * 0.07) * dt, at.y + 40, 160);
			v[i].z = wrap(v[i].z + Math.cos(i * 1.7 + v[i].y * 0.05) * 0.2 * dt, at.z, 360);
		}
		this.embers.geometry.verticesNeedUpdate = true;
	}
});
