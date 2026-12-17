var racer = racer || {};

/**
 * Knows the route of the track. Positions are given as (s, lat):
 *  s   = distance along the lap, in path points (0 = start line, 25 units apart)
 *  lat = sideways distance from the centre line in units, positive to the left
 */
racer.TrackPath = function(flat, heightMap)
{
	this.x = [];
	this.z = [];
	this.h = [];
	for(var i = 0; i < flat.length; i += 3)
	{
		this.x.push(flat[i]);
		this.z.push(flat[i + 1]);
		this.h.push(flat[i + 2]);
	}

	this.length = this.x.length;
	this.spacing = 25;
	this.halfWidth = 40;
	this.heightMap = heightMap;
	this.bridge = null;

	this.heading = [];
	for(i = 0; i < this.length; i++)
	{
		var a = this.wrap(i - 1), b = this.wrap(i + 1);
		this.heading.push(Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]));
	}
}

racer.TrackPath.angleDelta = function(a, b)
{
	var d = (a - b) % (Math.PI * 2);
	if(d > Math.PI) d -= Math.PI * 2;
	if(d < -Math.PI) d += Math.PI * 2;
	return d;
}

racer.TrackPath.prototype.wrap = function(s)
{
	return ((s % this.length) + this.length) % this.length;
}

/** Signed shortest distance along the lap from b to a. */
racer.TrackPath.prototype.delta = function(a, b)
{
	var d = this.wrap(a - b);
	return d > this.length / 2 ? d - this.length : d;
}

/** World position, height and heading at (s, lat). */
racer.TrackPath.prototype.at = function(s, lat)
{
	s = this.wrap(s);
	var i = Math.floor(s), j = this.wrap(i + 1), f = s - i;
	var heading = this.heading[i] + racer.TrackPath.angleDelta(this.heading[j], this.heading[i]) * f;

	return {
		x: this.x[i] + (this.x[j] - this.x[i]) * f + Math.cos(heading) * lat,
		z: this.z[i] + (this.z[j] - this.z[i]) * f - Math.sin(heading) * lat,
		y: this.h[i] + (this.h[j] - this.h[i]) * f,
		heading: heading
	};
}

/** How sharply the track turns over the next `span` points, in radians. Positive is left. */
racer.TrackPath.prototype.bend = function(s, span)
{
	return racer.TrackPath.angleDelta(
		this.heading[Math.floor(this.wrap(s + span))],
		this.heading[Math.floor(this.wrap(s))]
	);
}

/** Finds (s, lat) of a world position. `hint` is the previous s, or null to search everywhere. */
racer.TrackPath.prototype.locate = function(x, z, hint)
{
	var best = 0, bestDist = Infinity, i, k, d;
	var from = hint == null ? 0 : Math.floor(hint) - 14;
	var to = hint == null ? this.length : from + 29;

	for(i = from; i < to; i++)
	{
		k = this.wrap(i);
		d = (this.x[k] - x) * (this.x[k] - x) + (this.z[k] - z) * (this.z[k] - z);
		if(d < bestDist) { bestDist = d; best = k; }
	}

	// On the shortcut, progress runs along the bridge instead.
	if(this.bridge && this.bridge.open && bestDist > 45 * 45)
	{
		var b = this.bridge, bi = 0, bd = Infinity;
		for(i = 0; i < b.points.length; i++)
		{
			d = (b.points[i].x - x) * (b.points[i].x - x) + (b.points[i].z - z) * (b.points[i].z - z);
			if(d < bd) { bd = d; bi = i; }
		}
		if(bd < 40 * 40)
			return {s: b.from + (b.to - b.from) * bi / (b.points.length - 1), lat: 0, onBridge: true};
	}

	if(bestDist > 160 * 160 && hint != null) return this.locate(x, z, null);

	var h = this.heading[best], dx = x - this.x[best], dz = z - this.z[best];
	return {
		s: this.wrap(best + (dx * Math.sin(h) + dz * Math.cos(h)) / this.spacing),
		lat: dx * Math.cos(h) - dz * Math.sin(h),
		onBridge: false
	};
}

/** Flat strip following the track between s0 and s1, from latA to latB. */
racer.TrackPath.prototype.ribbon = function(s0, s1, latA, latB, lift)
{
	var rows = [];
	for(var s = s0; s <= s1; s++)
	{
		var a = this.at(s, latA), b = this.at(s, latB);
		rows.push([new THREE.Vector3(a.x, a.y + lift, a.z), new THREE.Vector3(b.x, b.y + lift, b.z)]);
	}
	return racer.TrackPath.strip(rows);
}

/** Builds a geometry from pairs of points. */
racer.TrackPath.strip = function(rows)
{
	var g = new THREE.Geometry();
	for(var i = 0; i < rows.length; i++)
	{
		g.vertices.push(rows[i][0], rows[i][1]);
		if(i == 0) continue;

		var n = i * 2;
		var v0 = (i - 1) / 2, v1 = i / 2;
		g.faces.push(new THREE.Face3(n - 2, n - 1, n), new THREE.Face3(n - 1, n + 1, n));
		g.faceVertexUvs[0].push(
			[new THREE.UV(0, v0), new THREE.UV(1, v0), new THREE.UV(0, v1)],
			[new THREE.UV(1, v0), new THREE.UV(1, v1), new THREE.UV(0, v1)]
		);
	}
	g.computeFaceNormals();
	g.computeBoundingSphere();
	return g;
}

/** Unlit glowing mesh, visible from both sides. */
racer.glowMesh = function(geometry, color, opacity, additive)
{
	var mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
		color: color,
		transparent: true,
		opacity: opacity,
		blending: additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
		depthWrite: false
	}));
	mesh.doubleSided = true;
	return mesh;
}
