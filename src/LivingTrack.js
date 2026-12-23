var racer = racer || {};

/**
 * The parts of the track that change during a race: charge strips, and on the final
 * lap the falling sections and the shortcut bridge.
 */
racer.LivingTrack = function(scene, path, trackMesh, collisionMap, features)
{
	this.path = path;
	this.collisionMap = collisionMap;

	// Charge strips: from, to (path points) and centre (units left of the middle)
	this.strips = features.strips;
	this.stripHalf = 10;

	// Half the track's width falls: side 1 is left, -1 is right. Keep clear of the boost pads.
	this.sections = features.sections.map(function(s) { return {from: s.from, to: s.to, side: s.side}; });

	this.state = 'calm'; // calm, warning, broken
	this.clock = 0;
	this.warningTime = 240;

	this.buildStrips(scene);
	this.cutSections(scene, trackMesh);
	this.buildBridge(scene, features.bridge);
	this.reset();
}

racer.LivingTrack.prototype.buildStrips = function(scene)
{
	this.stripMeshes = [];
	for(var i = 0; i < this.strips.length; i++)
	{
		var s = this.strips[i], half = this.stripHalf;
		var glow = racer.glowMesh(this.path.ribbon(s.from, s.to, s.lat + half, s.lat - half, -3.6), 0x1ee07a, 0.4);
		scene.add(glow);
		this.stripMeshes.push(glow);
		scene.add(racer.glowMesh(this.path.ribbon(s.from, s.to, s.lat + half, s.lat + half - 1.2, -3.5), 0xa0ffcc, 0.9));
		scene.add(racer.glowMesh(this.path.ribbon(s.from, s.to, s.lat - half + 1.2, s.lat - half, -3.5), 0xa0ffcc, 0.9));
	}
}

racer.LivingTrack.prototype.onStrip = function(loc)
{
	if(loc.onBridge) return false;
	for(var i = 0; i < this.strips.length; i++)
	{
		var s = this.strips[i];
		if(loc.s >= s.from && loc.s <= s.to && Math.abs(loc.lat - s.lat) < this.stripHalf + 2) return true;
	}
	return false;
}

/** Moves the faces of each falling section out of the track mesh into a mesh of their own. */
racer.LivingTrack.prototype.cutSections = function(scene, trackMesh)
{
	var source = trackMesh.geometry, path = this.path, i, j;
	var where = [];
	for(i = 0; i < source.vertices.length; i++)
	{
		var v = source.vertices[i];
		where.push(path.locate(v.x, v.z, null));
	}

	// The model is made of cross-sections with a vertex on the centre line. Snap to those.
	var rings = where.filter(function(w) { return Math.abs(w.lat) < 5; }).map(function(w) { return w.s; });
	function snap(s)
	{
		return rings.reduce(function(a, b) { return Math.abs(b - s) < Math.abs(a - s) ? b : a; });
	}

	for(j = 0; j < this.sections.length; j++)
	{
		var sec = this.sections[j];
		sec.from = snap(sec.from);
		sec.to = snap(sec.to);

		var g = new THREE.Geometry(), map = {}, keepF = [], keepU = [];
		for(i = 0; i < source.faces.length; i++)
		{
			var f = source.faces[i], uv = source.faceVertexUvs[0][i];
			var a = where[f.a], b = where[f.b], c = where[f.c];
			var s = (a.s + b.s + c.s) / 3;
			var inside = s > sec.from && s < sec.to && Math.min(a.lat * sec.side, b.lat * sec.side, c.lat * sec.side) > -5;
			if(!inside) { keepF.push(f); keepU.push(uv); continue; }

			var ids = [f.a, f.b, f.c].map(function(id)
			{
				if(map[id] == undefined) map[id] = g.vertices.push(source.vertices[id].clone()) - 1;
				return map[id];
			});
			f.a = ids[0]; f.b = ids[1]; f.c = ids[2];
			g.faces.push(f);
			g.faceVertexUvs[0].push(uv);
		}
		source.faces = keepF;
		source.faceVertexUvs[0] = keepU;

		// Turn around its own middle when it falls
		g.computeBoundingBox();
		var box = g.boundingBox;
		sec.home = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.min.z + box.max.z) / 2);
		for(i = 0; i < g.vertices.length; i++) g.vertices[i].subSelf(sec.home);
		g.computeBoundingSphere();
		g.computeTangents();

		sec.mesh = new THREE.Mesh(g, trackMesh.material);
		sec.mesh.castShadow = trackMesh.castShadow;
		sec.mesh.receiveShadow = trackMesh.receiveShadow;
		sec.home.addSelf(trackMesh.position);
		scene.add(sec.mesh);

		sec.warning = racer.glowMesh(path.ribbon(Math.ceil(sec.from), Math.floor(sec.to), 2 * sec.side, 38 * sec.side, -3.4), 0xff2010, 0.5);
		scene.add(sec.warning);
		sec.edge = racer.glowMesh(path.ribbon(Math.ceil(sec.from), Math.floor(sec.to), 0.5 * sec.side, -1.5 * sec.side, -3.3), 0xff5030, 0.95);
		scene.add(sec.edge);
	}
}

/** The shortcut: a hard-light bridge between two nearby parts of the track. */
racer.LivingTrack.prototype.buildBridge = function(scene, where)
{
	var path = this.path, from = where.from, to = where.to, n = 44;
	var a = path.at(from, 0), b = path.at(to, 0);
	var span = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
	var pull = span * 0.9, points = [], i;

	for(i = 0; i <= n; i++)
	{
		var t = i / n, t2 = t * t, t3 = t2 * t;
		var h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
		points.push({
			x: h00 * a.x + h10 * pull * Math.sin(a.heading) + h01 * b.x + h11 * pull * Math.sin(b.heading),
			z: h00 * a.z + h10 * pull * Math.cos(a.heading) + h01 * b.z + h11 * pull * Math.cos(b.heading),
			y: a.y + (b.y - a.y) * t
		});
	}
	for(i = 0; i <= n; i++)
	{
		var p = points[Math.max(0, i - 1)], q = points[Math.min(n, i + 1)];
		points[i].heading = Math.atan2(q.x - p.x, q.z - p.z);
	}

	this.bridge = {from: from, to: to, points: points, open: false, side: where.side, half: 22, span: span};
	path.bridge = this.bridge;

	function rows(l0, l1, lift)
	{
		return points.map(function(p)
		{
			var c = Math.cos(p.heading), s = Math.sin(p.heading);
			return [new THREE.Vector3(p.x + c * l0, p.y + lift, p.z - s * l0), new THREE.Vector3(p.x + c * l1, p.y + lift, p.z - s * l1)];
		});
	}
	this.bridge.meshes = [
		racer.glowMesh(racer.TrackPath.strip(rows(24, -24, -4.2)), 0x0a3c5c, 0.75, false),
		racer.glowMesh(racer.TrackPath.strip(rows(24, 21.5, -3.6)), 0x40d8ff, 0.95),
		racer.glowMesh(racer.TrackPath.strip(rows(-21.5, -24, -3.6)), 0x40d8ff, 0.95),
		racer.glowMesh(racer.TrackPath.strip(rows(1, -1, -3.6)), 0x40d8ff, 0.6)
	];

	// A hexagonal gate where the bridge leaves the track, so it can be seen from afar
	var gate = points[7];
	var ring = racer.glowMesh(new THREE.TorusGeometry(27, 1.3, 6, 6), 0x40d8ff, 0.95);
	ring.position.set(gate.x, gate.y + 14, gate.z);
	ring.rotation.y = gate.heading;
	this.bridge.meshes.push(ring);

	for(i = 0; i < this.bridge.meshes.length; i++) scene.add(this.bridge.meshes[i]);
}

/** Opens or closes the way through the walls by editing the collision and height maps. */
racer.LivingTrack.prototype.openBridge = function(open)
{
	var b = this.bridge, i, j;
	if(open == b.open) return;
	b.open = open;

	var col = this.collisionMap.pixels, hgt = this.path.heightMap.pixels, w = col.width;
	var ratio = racer.Track.pixelRatio;

	if(!open)
	{
		for(i = b.saved.length - 1; i >= 0; i--)
		{
			var old = b.saved[i];
			for(j = 0; j < 3; j++) { col.data[old[0] + j] = old[1][j]; hgt.data[old[0] + j] = old[2][j]; }
		}
		b.saved = null;
	}
	else
	{
		b.saved = [];
		var reach = b.half * ratio;

		// Nearest bridge point for every pixel around it
		var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
		var pts = b.points.map(function(p)
		{
			var q = {x: w / 2 + p.x * ratio, z: w / 2 + p.z * ratio, y: p.y};
			minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
			minZ = Math.min(minZ, q.z); maxZ = Math.max(maxZ, q.z);
			return q;
		});
		for(var z = Math.floor(minZ - 14); z <= maxZ + 14; z++)
		for(var x = Math.floor(minX - 14); x <= maxX + 14; x++)
		{
			var best = Infinity, y = 0;
			for(i = 1; i < pts.length; i++)
			{
				var p = pts[i - 1], q = pts[i], dx = q.x - p.x, dz = q.z - p.z;
				var t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)));
				var ex = p.x + dx * t - x, ez = p.z + dz * t - z, d = ex * ex + ez * ez;
				if(d < best) { best = d; y = p.y + (q.y - p.y) * t; }
			}
			best = Math.sqrt(best);
			if(best > reach + 4) continue;

			var k = (z * w + x) * 4;
			var onTrack = col.data[k] > 250;
			b.saved.push([k, [col.data[k], col.data[k + 1], col.data[k + 2]], [hgt.data[k], hgt.data[k + 1], hgt.data[k + 2]]]);

			if(best <= reach && !onTrack) col.data[k] = col.data[k + 1] = col.data[k + 2] = 255;
			if(!onTrack)
			{
				var v = Math.round(y * 10);
				hgt.data[k] = v % 255;
				hgt.data[k + 1] = Math.floor(v / 255) % 255;
				hgt.data[k + 2] = Math.floor(v / 65025);
			}
		}
	}

	for(i = 0; i < b.meshes.length; i++) b.meshes[i].visible = open;
}

racer.LivingTrack.prototype.reset = function()
{
	this.state = 'calm';
	this.clock = 0;
	this.openBridge(false);
	for(var i = 0; i < this.bridge.meshes.length; i++) this.bridge.meshes[i].visible = false;
	for(i = 0; i < this.sections.length; i++) this.mend(this.sections[i]);
}

/** Puts a section back. */
racer.LivingTrack.prototype.mend = function(s)
{
	s.state = 'calm';
	s.clock = 0;
	s.until = 0; // frames until it is rebuilt; 0 stays broken
	s.owner = null;
	s.mesh.position.copy(s.home);
	s.mesh.rotation.set(0, 0, 0);
	s.mesh.visible = true;
	s.warning.visible = s.edge.visible = false;
	if(s.trim) s.trim.visible = true;
}

/** Starts the final-lap changes: everything breaks for good and the bridge opens. */
racer.LivingTrack.prototype.trigger = function()
{
	if(this.state != 'calm') return;
	this.state = 'warning';
	this.openBridge(true);
	for(var i = 0; i < this.sections.length; i++)
	{
		var s = this.sections[i];
		s.until = 0;
		if(s.state == 'calm') { s.state = 'warning'; s.clock = 0; s.wait = this.warningTime; }
	}
}

/** Drops one section early for a while. Returns false when it is already going. */
racer.LivingTrack.prototype.sabotage = function(section, owner)
{
	if(section.state != 'calm') return false;
	section.state = 'warning';
	section.clock = 0;
	section.wait = 55;
	section.until = 620;
	section.owner = owner;
	return true;
}

/** Breaks everything at once, for races that start that way. */
racer.LivingTrack.prototype.rush = function()
{
	this.trigger();
	for(var i = 0; i < this.sections.length; i++) this.sections[i].wait = 0;
}

racer.LivingTrack.prototype.update = function(dt)
{
	this.clock += dt;

	var pulse = 0.5 + 0.5 * Math.sin(this.clock * 0.09), i;
	for(i = 0; i < this.stripMeshes.length; i++) this.stripMeshes[i].material.opacity = 0.25 + 0.3 * pulse;
	if(this.bridge.open) this.bridge.meshes[3].material.opacity = 0.25 + 0.6 * pulse;

	for(i = 0; i < this.sections.length; i++)
	{
		var s = this.sections[i];
		if(s.state == 'calm') continue;
		s.clock += dt;

		if(s.state == 'warning' && s.clock > s.wait)
		{
			s.state = 'broken';
			s.clock = 0;
			if(this.state == 'warning') this.state = 'broken';
		}
		s.warning.visible = s.state == 'warning';
		s.warning.material.opacity = Math.sin(this.clock * 0.3) > 0 ? 0.6 : 0.15;
		s.edge.visible = true;
		if(s.trim) s.trim.visible = s.state != 'broken'; // lights a track put on the section

		if(s.state != 'broken') continue;
		if(s.mesh.visible)
		{
			s.mesh.position.y -= s.clock * 0.09 * dt;
			s.mesh.rotation.x += 0.0025 * dt * (i % 2 ? 1 : -1);
			s.mesh.rotation.z += 0.004 * dt * s.side;
			if(s.clock > 500) s.mesh.visible = false;
		}
		if(s.until && s.clock > s.until) this.mend(s);
	}
}

/** The missing section under a place on the track, or null. */
racer.LivingTrack.prototype.overHole = function(loc)
{
	if(loc.onBridge) return null;
	for(var i = 0; i < this.sections.length; i++)
	{
		var s = this.sections[i];
		if(s.state == 'broken' && loc.s > s.from && loc.s < s.to && loc.lat * s.side > 3) return s;
	}
	return null;
}

/** Side to keep to (1 left, -1 right) when a section is gone or going just ahead; 0 when clear. */
racer.LivingTrack.prototype.safeSide = function(s, lookAhead)
{
	for(var i = 0; i < this.sections.length; i++)
	{
		var sec = this.sections[i];
		if(sec.state != 'calm' && s > sec.from - lookAhead && s < sec.to + 2) return -sec.side;
	}
	return 0;
}
