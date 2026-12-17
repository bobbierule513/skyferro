var racer = racer || {};

/**
 * Tools for maps made in code rather than from model files. See Nightfall and Caldera.
 *
 * On top of what Track asks for, such a map sets:
 *  points (see TrackBuilder), pads [{s, lat}], edges [left, right] colours, accent
 */
racer.GeneratedTrack = racer.Track.extend({

	load: function(opts, quality)
	{
		this.lib = new racer.Loader(opts);
		this.lib.load(this.commonAssets(quality));
	},

	/** Repeatable numbers, so the city is the same every time. */
	dice: function(seed)
	{
		return function()
		{
			seed = (seed * 16807) % 2147483647;
			return (seed - 1) / 2147483646;
		};
	},

	canvas: function(width, height, draw)
	{
		var c = document.createElement('canvas');
		c.width = width;
		c.height = height;
		draw(c.getContext('2d'), width, height);

		var t = new THREE.Texture(c);
		t.wrapS = t.wrapT = THREE.RepeatWrapping;
		t.anisotropy = 4;
		t.needsUpdate = true;
		return t;
	},

	surface: function(quality, diffuse, shine, ambient)
	{
		if(quality < 2) return new THREE.MeshBasicMaterial({map: diffuse});

		function flat(color)
		{
			return function(ctx, w, h) { ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); };
		}
		return racer.Utils.createNormalMaterial({
			diffuse: diffuse,
			specular: this.canvas(4, 4, flat(shine)),
			normal: this.canvas(4, 4, flat('rgb(128,128,255)')),
			ambient: ambient,
			shininess: 60,
			metal: false,
			perPixel: false
		});
	},

	/**
	 * Paints a sky. paint(x, y, z, noise, hash) gets a direction and returns [r, g, b].
	 * noise is smooth, hash is random; both give 0..1 for any x, y, z.
	 */
	cube: function(quality, seed, paint)
	{
		var size = quality < 2 ? 256 : 512, faces = [], dice = this.dice(seed), table = [], i;
		for(i = 0; i < 4096; i++) table.push(dice());

		function hash(x, y, z) { return table[(x * 73 + y * 179 + z * 283 + 400000) & 4095]; }
		function mix(a, b, t) { return a + (b - a) * t; }
		function noise(x, y, z)
		{
			var X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
			fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
			return mix(
				mix(mix(hash(X, Y, Z), hash(X + 1, Y, Z), fx), mix(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), fx), fy),
				mix(mix(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), fx), mix(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), fx), fy), fz);
		}

		// Direction through each face of the cube, in the order right, left, top, bottom, front, back
		var views = [
			function(s, t) { return [1, -t, -s]; }, function(s, t) { return [-1, -t, s]; },
			function(s, t) { return [s, 1, t]; }, function(s, t) { return [s, -1, -t]; },
			function(s, t) { return [s, -t, 1]; }, function(s, t) { return [-s, -t, -1]; }
		];

		for(i = 0; i < 6; i++)
		{
			var c = document.createElement('canvas');
			c.width = c.height = size;
			var ctx = c.getContext('2d'), image = ctx.createImageData(size, size), d = image.data, k = 0;

			for(var y = 0; y < size; y++)
			for(var x = 0; x < size; x++, k += 4)
			{
				var v = views[i]((x + 0.5) / size * 2 - 1, (y + 0.5) / size * 2 - 1);
				var l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
				var rgb = paint(v[0] / l, v[1] / l, v[2] / l, noise, hash);
				d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = 255;
			}
			ctx.putImageData(image, 0, 0);
			faces.push(c);
		}

		var cube = new THREE.Texture(faces, new THREE.CubeRefractionMapping());
		cube.flipY = false;
		cube.needsUpdate = true;
		return cube;
	},

	prepare: function()
	{
		// The same track every time, so build it once
		if(!this.builder)
		{
			this.builder = new racer.TrackBuilder(this.points);
			var made = this.builder.maps(new racer.TrackPath(this.builder.line, null), this.pads);
			this.collisionMap = made.collision;
			this.heightMap = made.height;
		}
		return new racer.TrackPath(this.builder.line, this.heightMap);
	},

	/** The arrows that mark the red squares on the collision map. */
	buildPads: function(scene, path)
	{
		for(var i = 0; i < this.pads.length; i++)
		{
			var pad = this.pads[i];
			for(var j = 0; j < 3; j++)
			{
				var rows = [];
				for(var side = -1; side <= 1; side++)
				{
					var s = pad.s - 0.75 + j * 0.6 + (side == 0 ? 0.45 : 0);
					var a = path.at(s, pad.lat + side * 17), b = path.at(s + 0.3, pad.lat + side * 17);
					rows.push([new THREE.Vector3(a.x, a.y - 4.2, a.z), new THREE.Vector3(b.x, b.y - 4.2, b.z)]);
				}
				scene.add(racer.glowMesh(racer.TrackPath.strip(rows), 0x22c8ff, 0.95));
			}
		}
	},

	buildStart: function(scene, path)
	{
		var accent = this.accent;
		var sign = this.canvas(1024, 256, function(c, w, h)
		{
			c.fillStyle = '#0a0c1c';
			c.fillRect(0, 0, w, h);
			c.strokeStyle = accent;
			c.lineWidth = 8;
			c.strokeRect(6, 6, w - 12, h - 12);
			c.fillStyle = '#ffffff';
			c.font = "230px BebasNeueRegular, Arial";
			c.textAlign = 'center';
			c.fillText('START', w / 2, 208);
		});

		// Facing the ships: their left is the sign's left
		var a = path.at(0, 44), b = path.at(0, -44);
		var g = racer.TrackPath.strip([
			[new THREE.Vector3(a.x, a.y + 42, a.z), new THREE.Vector3(a.x, a.y + 25, a.z)],
			[new THREE.Vector3(b.x, b.y + 42, b.z), new THREE.Vector3(b.x, b.y + 25, b.z)]
		]);
		g.faceVertexUvs[0] = [
			[new THREE.UV(0, 1), new THREE.UV(0, 0), new THREE.UV(1, 1)],
			[new THREE.UV(0, 0), new THREE.UV(1, 0), new THREE.UV(1, 1)]
		];
		var board = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: sign}));
		board.doubleSided = true;
		scene.add(board);

		for(var side = -1; side <= 1; side += 2)
		{
			var p = path.at(0, 46 * side);
			var post = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 52, 6), new THREE.MeshBasicMaterial({color: 0x39406c}));
			post.position.set(p.x, p.y + 21, p.z);
			scene.add(post);
		}
	},

	/** Neon along both edges. Falling sections get their own pieces, which go out with them. */
	decorate: function(scene, path, living)
	{
		for(var side = -1; side <= 1; side += 2)
		{
			var color = this.edges[side > 0 ? 0 : 1], from = 0;
			var holes = living.sections.filter(function(s) { return s.side == side; }).sort(function(a, b) { return a.from - b.from; });

			function edge(a, b) { return racer.glowMesh(path.ribbon(a, b, 47.5 * side, 44 * side, 0.6), color, 0.95); }

			for(var i = 0; i <= holes.length; i++)
			{
				var end = i < holes.length ? Math.round(holes[i].from) : path.length;
				// In short pieces, so those out of sight aren't drawn
				for(var s = from; s < end; s += 75) scene.add(edge(s, Math.min(end, s + 75)));
				if(i == holes.length) break;

				from = Math.round(holes[i].to);
				holes[i].trim = edge(end, from);
				scene.add(holes[i].trim);
			}
		}
	}
});
