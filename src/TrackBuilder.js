var racer = racer || {};

/**
 * Makes a whole track from a short list of points: the centre line, the collision and
 * height maps the physics reads, and the 3D model. No files needed.
 *
 * points: [x, z, height], in race order, as a closed loop inside +-2850. The first
 * point is the start line. Keep bends wider than 200 units and strands 250 apart.
 */
racer.TrackBuilder = function(points)
{
	this.SIZE = 2048;
	this.RATIO = 2048 / 6000;
	this.SPACING = 25;
	this.HALF = 41; // from the centre line to the walls

	this.line = this.resample(points);
}

/** Smooth closed curve through the points, as x,z,height triples at even spacing. */
racer.TrackBuilder.prototype.resample = function(points)
{
	var n = points.length, dense = [], i, j, k;

	// Centripetal Catmull-Rom: no loops or overshoot between uneven points
	function knot(a, b) { return Math.pow((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]), 0.25); }
	for(i = 0; i < n; i++)
	{
		var p = [points[(i + n - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]];
		var t0 = 0, t1 = knot(p[0], p[1]), t2 = t1 + knot(p[1], p[2]), t3 = t2 + knot(p[2], p[3]);
		for(j = 0; j < 60; j++)
		{
			var t = t1 + (t2 - t1) * j / 60, q = [];
			for(k = 0; k < 3; k++)
			{
				var a1 = ((t1 - t) * p[0][k] + (t - t0) * p[1][k]) / (t1 - t0);
				var a2 = ((t2 - t) * p[1][k] + (t - t1) * p[2][k]) / (t2 - t1);
				var a3 = ((t3 - t) * p[2][k] + (t - t2) * p[3][k]) / (t3 - t2);
				var b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
				var b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
				q.push(((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1));
			}
			dense.push(q);
		}
	}

	var length = [0];
	for(i = 0; i < dense.length; i++)
	{
		var u = dense[i], v = dense[(i + 1) % dense.length];
		length.push(length[i] + Math.sqrt((u[0] - v[0]) * (u[0] - v[0]) + (u[1] - v[1]) * (u[1] - v[1])));
	}

	var total = length[dense.length], count = Math.round(total / this.SPACING), out = [];
	for(i = 0, j = 0; i < count; i++)
	{
		var s = total * i / count;
		while(length[j + 1] < s) j++;
		var f = (s - length[j]) / (length[j + 1] - length[j]);
		var c = dense[j], d = dense[(j + 1) % dense.length];
		for(k = 0; k < 3; k++) out.push(c[k] + (d[k] - c[k]) * f);
	}
	return out;
}

/** A track point by index, wrapping round the lap. */
racer.TrackBuilder.prototype.point = function(i)
{
	var n = this.line.length / 3;
	i = ((i % n) + n) % n * 3;
	return {x: this.line[i], z: this.line[i + 1], y: this.line[i + 2]};
}

/**
 * Draws the two maps. Collision: white is track, black is not, red is a boost pad.
 * Height: packed into RGB, ten steps a unit; white where there is no track.
 * @param pads [{s, lat}]
 */
racer.TrackBuilder.prototype.maps = function(path, pads)
{
	var size = this.SIZE, ratio = this.RATIO, half = this.HALF * ratio, reach = half + 6;
	var near = new Float32Array(size * size), high = new Float32Array(size * size);
	var n = this.line.length / 3, i, x, z, k;
	for(i = 0; i < near.length; i++) near[i] = 1e9;

	for(i = 0; i < n; i++)
	{
		var a = this.point(i), b = this.point(i + 1);
		var ax = size / 2 + a.x * ratio, az = size / 2 + a.z * ratio, bx = size / 2 + b.x * ratio, bz = size / 2 + b.z * ratio;
		var dx = bx - ax, dz = bz - az, len = dx * dx + dz * dz;

		for(z = Math.floor(Math.min(az, bz) - reach); z <= Math.max(az, bz) + reach; z++)
		for(x = Math.floor(Math.min(ax, bx) - reach); x <= Math.max(ax, bx) + reach; x++)
		{
			var t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
			var ex = ax + dx * t - x, ez = az + dz * t - z, d = ex * ex + ez * ez;
			k = z * size + x;
			if(d < near[k])
			{
				near[k] = d;
				high[k] = a.y + (b.y - a.y) * t;
			}
		}
	}

	var collision = new Uint8ClampedArray(size * size * 4), height = new Uint8ClampedArray(size * size * 4);
	for(i = 0; i < near.length; i++)
	{
		k = i * 4;
		var far = Math.sqrt(near[i]);
		collision[k] = collision[k + 1] = collision[k + 2] = Math.max(0, Math.min(1, half + 0.5 - far)) * 255;
		collision[k + 3] = height[k + 3] = 255;

		if(far > reach) { height[k] = height[k + 1] = height[k + 2] = 255; continue; }
		var v = Math.round(high[i] * 10);
		height[k] = v % 255;
		height[k + 1] = Math.floor(v / 255) % 255;
		height[k + 2] = Math.floor(v / 65025);
	}

	for(i = 0; i < pads.length; i++)
	{
		var pad = path.at(pads[i].s, pads[i].lat), sin = Math.sin(pad.heading), cos = Math.cos(pad.heading);
		var px = Math.round(size / 2 + pad.x * ratio), pz = Math.round(size / 2 + pad.z * ratio);
		for(z = -10; z <= 10; z++)
		for(x = -10; x <= 10; x++)
		{
			if(Math.abs(x * sin + z * cos) > 6.5 || Math.abs(x * cos - z * sin) > 6.5) continue;
			k = ((pz + z) * size + px + x) * 4;
			collision[k + 1] = collision[k + 2] = 0;
		}
	}

	function map(data)
	{
		var m = Object.create(racer.ImageData.prototype);
		m.pixels = {width: size, height: size, data: data};
		m.loaded = true;
		return m;
	}
	return {collision: map(collision), height: map(height)};
}

/** Sideways distance and height of each corner of the track's cross-section. */
racer.TrackBuilder.PROFILE = [
	[50, -15], [47, 0], [44, 0], [41, -5], [20, -5], [0, -5], [-20, -5], [-41, -5], [-44, 0], [-47, 0], [-50, -15], [26, -20], [0, -20], [-26, -20]
];
// Walked in order round the outside: across the top, then back underneath
racer.TrackBuilder.LOOP = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13, 12, 11, 0];

/** The track model. Texture u runs round the cross-section, v along the lap. */
racer.TrackBuilder.prototype.model = function(path)
{
	var g = new THREE.Geometry(), profile = racer.TrackBuilder.PROFILE, loop = racer.TrackBuilder.LOOP;
	var n = path.length, step = 2, rings = Math.floor(n / step), i, j;

	var u = [0];
	for(j = 1; j < loop.length; j++)
	{
		var a = profile[loop[j - 1]], b = profile[loop[j]];
		u.push(u[j - 1] + Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])));
	}
	for(j = 0; j < u.length; j++) u[j] /= u[loop.length - 1];

	for(i = 0; i < rings; i++)
	for(j = 0; j < profile.length; j++)
	{
		var p = path.at(i * step, profile[j][0]);
		g.vertices.push(new THREE.Vector3(p.x, p.y + profile[j][1], p.z));
	}

	var w = profile.length, tile = 8; // path points per texture repeat
	for(i = 0; i < rings; i++)
	{
		var next = (i + 1) % rings, v0 = i * step / tile, v1 = (i + 1) * step / tile;
		for(j = 1; j < loop.length; j++)
		{
			var p0 = i * w + loop[j - 1], p1 = i * w + loop[j], q0 = next * w + loop[j - 1], q1 = next * w + loop[j];
			g.faces.push(new THREE.Face3(p0, p1, q0), new THREE.Face3(p1, q1, q0));
			g.faceVertexUvs[0].push(
				[new THREE.UV(u[j - 1], v0), new THREE.UV(u[j], v0), new THREE.UV(u[j - 1], v1)],
				[new THREE.UV(u[j], v0), new THREE.UV(u[j], v1), new THREE.UV(u[j - 1], v1)]
			);
		}
	}
	g.computeFaceNormals();
	for(i = 0; i < g.faces.length; i++)
	{
		var normal = g.faces[i].normal; // flat plates; the lit materials want one per corner
		g.faces[i].vertexNormals = [normal.clone(), normal.clone(), normal.clone()];
	}
	g.computeBoundingSphere();
	return g;
}
