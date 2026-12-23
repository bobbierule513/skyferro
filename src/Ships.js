var racer = racer || {};

/** The five ships: what they cost, how they handle and what their power does. */
racer.Ships = {
	MAX: 5,
	COSTS: [100, 180, 300, 480, 750],

	list: [
		{id: 'ferro', name: 'Ferro', price: 0, speed: 1, shield: 1, boost: 1, grip: 1, power: 'overdrive', text: 'Balanced. Smash ships out of your way.'},
		{id: 'phantom', name: 'Phantom', price: 500, speed: 1.015, shield: 0.85, boost: 1, grip: 1.05, power: 'ghost', text: 'Quick but fragile. Fly straight through trouble.'},
		{id: 'magnet', name: 'Magnet', price: 800, speed: 1, shield: 1, boost: 1.1, grip: 0.98, power: 'tractor', text: 'Strong boost. Drag the leader back to you.'},
		{id: 'titan', name: 'Titan', price: 1200, speed: 0.985, shield: 1.35, boost: 1, grip: 0.95, power: 'shockwave', text: 'A flying fortress. Clear everything around you.'},
		{id: 'surge', name: 'Surge', price: 1700, speed: 1.01, shield: 0.95, boost: 1.05, grip: 1.03, power: 'lightning', text: 'Sharp handling. Strike three rivals at once.'}
	],

	upgrades: {
		speed: {name: 'Engine', text: 'Top speed'},
		shield: {name: 'Shield', text: 'Less damage taken'},
		boost: {name: 'Boost', text: 'Faster and cheaper boost'},
		grip: {name: 'Thrusters', text: 'Sharper turning'},
		weapon: {name: 'Weapons', text: 'Power recharges faster, pickups hit harder'}
	},

	get: function(id)
	{
		for(var i = 0; i < racer.Ships.list.length; i++) if(racer.Ships.list[i].id == id) return racer.Ships.list[i];
		return null;
	},

	/** Upgrade levels the player has on a ship. */
	levels: function(id)
	{
		var out = {};
		for(var k in racer.Ships.upgrades) out[k] = racer.Save.level(id, k);
		return out;
	},

	total: function(levels)
	{
		var n = 0;
		for(var k in levels) n += levels[k];
		return n;
	},

	/** Extra parts on the hull: 0 at first, 3 when nearly everything is upgraded. */
	tier: function(levels)
	{
		var n = racer.Ships.total(levels);
		return n >= 15 ? 3 : n >= 8 ? 2 : n >= 3 ? 1 : 0;
	},

	/** Applies a ship's character and upgrades on top of the standard handling. */
	tune: function(racerEntry)
	{
		var kind = racer.Ships.get(racerEntry.kind), up = racerEntry.levels, ship = racerEntry.ship, a = racerEntry.abilities;
		ship.maxSpeed *= kind.speed * (1 + 0.012 * up.speed);
		ship.angularSpeed *= kind.grip * (1 + 0.025 * up.grip);
		ship.airAngularSpeed *= kind.grip * (1 + 0.025 * up.grip);
		ship.damageFactor /= kind.shield * (1 + 0.09 * up.shield);
		a.boostSpeed = 2.6 * kind.boost * (1 + 0.03 * up.boost);
		a.boostCost = 0.0045 * (1 - 0.06 * up.boost);
	},

	/** Everyone equal, for times that are compared. */
	even: function()
	{
		return {speed: 0, shield: 0, boost: 0, grip: 0, weapon: 0};
	}
};

/** Builds low-poly hulls out of simple solids. Nose towards +z, engine at the back. */
racer.HullBuilder = function()
{
	this.g = new THREE.Geometry();
	// Each colour is a column of the shared texture
	this.columns = {paint: [0.02, 0.38], hull: [0.42, 0.68], dark: [0.72, 0.83], glow: [0.88, 0.97]};
}

/** One flat triangle or quad, turned to face away from `from`. */
racer.HullBuilder.prototype.face = function(points, from, color)
{
	var a = points[0], n, mid = new THREE.Vector3(), i, g = this.g, base = g.vertices.length, col = this.columns[color];
	n = new THREE.Vector3().cross(new THREE.Vector3().sub(points[1], a), new THREE.Vector3().sub(points[2], a));
	if(n.length() < 1e-6)
	{
		if(points.length == 4) this.face([points[0], points[2], points[3]], from, color);
		return;
	}
	n.normalize();
	for(i = 0; i < points.length; i++) mid.addSelf(points[i]);
	mid.divideScalar(points.length).subSelf(from);
	if(mid.dot(n) < 0) { points = points.slice().reverse(); n.multiplyScalar(-1); }

	var uv = points.map(function(p)
	{
		return new THREE.UV(col[0] + (col[1] - col[0]) * (0.5 + 0.5 * Math.max(-1, Math.min(1, p.x / 3.4))), 0.5 + p.z / 8);
	});
	for(i = 0; i < points.length; i++) g.vertices.push(points[i].clone());
	for(i = 2; i < points.length; i++)
	{
		var f = new THREE.Face3(base, base + i - 1, base + i, [n.clone(), n.clone(), n.clone()]);
		f.normal = n.clone();
		g.faces.push(f);
		g.faceVertexUvs[0].push([uv[0], uv[i - 1], uv[i]]);
	}
}

/** A body drawn through cross-sections: [z, y, half width, half height]. */
racer.HullBuilder.prototype.loft = function(x, sections, color, under)
{
	var shape = [[1, 0.3], [0.55, 1], [-0.55, 1], [-1, 0.3], [-1, -0.3], [-0.55, -1], [0.55, -1], [1, -0.3]], rings, i, j, self = this;
	rings = sections.map(function(s)
	{
		return shape.map(function(p) { return new THREE.Vector3(x + p[0] * s[2], s[1] + p[1] * s[3], s[0]); });
	});
	for(i = 1; i < rings.length; i++)
	{
		var a = sections[i - 1], b = sections[i], centre = new THREE.Vector3(x, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
		for(j = 0; j < 8; j++)
		{
			var k = (j + 1) % 8;
			self.face([rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]], centre, j >= 4 && j <= 6 ? under || 'dark' : color);
		}
	}
	[0, rings.length - 1].forEach(function(e)
	{
		var s = sections[e], inside = new THREE.Vector3(x, s[1], sections[e ? e - 1 : 1][0]);
		for(j = 1; j < 7; j++) self.face([rings[e][0], rings[e][j], rings[e][j + 1]], inside, 'dark');
	});
}

/** A flat plate from its outline [x, y, z]; the other side of the ship gets its mirror image. */
racer.HullBuilder.prototype.plate = function(outline, thick, color)
{
	for(var side = 1; side >= -1; side -= 2)
	{
		var top = outline.map(function(p) { return new THREE.Vector3(p[0] * side, p[1], p[2]); });
		var low = top.map(function(p) { return new THREE.Vector3(p.x, p.y - thick, p.z); });
		var centre = new THREE.Vector3(), i;
		for(i = 0; i < top.length; i++) centre.addSelf(top[i]);
		centre.divideScalar(top.length).y -= thick / 2;
		for(i = 2; i < top.length; i++)
		{
			this.face([top[0], top[i - 1], top[i]], centre, color);
			this.face([low[0], low[i - 1], low[i]], centre, 'dark');
		}
		for(i = 0; i < top.length; i++) this.face([top[i], top[(i + 1) % top.length], low[(i + 1) % top.length], low[i]], centre, 'hull');
	}
}

/** An upright plate, mirrored, standing at x and leaning outwards by `lean`. */
racer.HullBuilder.prototype.fin = function(x, y, z, length, height, lean, color)
{
	for(var side = 1; side >= -1; side -= 2)
	{
		var t = 0.09, foot = side * x, top = side * (x + lean);
		var a = [[foot, y, z + length], [foot, y, z], [top, y + height, z - length * 0.25], [top, y + height, z + length * 0.25]];
		var l = a.map(function(p) { return new THREE.Vector3(p[0] - t, p[1], p[2]); }), r = a.map(function(p) { return new THREE.Vector3(p[0] + t, p[1], p[2]); });
		var centre = new THREE.Vector3((foot + top) / 2, y + height / 2, z + length * 0.3);
		this.face(l, centre, color);
		this.face(r, centre, color);
		for(var i = 0; i < 4; i++) this.face([l[i], l[(i + 1) % 4], r[(i + 1) % 4], r[i]], centre, 'hull');
	}
}

/** A six-sided hoop round the hull. */
racer.HullBuilder.prototype.hoop = function(y, z, radius, thick, color)
{
	for(var i = 0; i < 6; i++)
	{
		var a = i / 6 * Math.PI * 2, b = (i + 1) / 6 * Math.PI * 2, pts = [];
		[a, b].forEach(function(t)
		{
			[radius, radius + thick].forEach(function(r)
			{
				[-thick, thick].forEach(function(d) { pts.push(new THREE.Vector3(Math.cos(t) * r, y + Math.sin(t) * r * 0.62, z + d)); });
			});
		});
		var centre = new THREE.Vector3();
		pts.forEach(function(p) { centre.addSelf(p); });
		centre.divideScalar(8);
		this.face([pts[2], pts[3], pts[7], pts[6]], centre, color);
		this.face([pts[0], pts[1], pts[5], pts[4]], centre, 'dark');
		this.face([pts[0], pts[2], pts[6], pts[4]], centre, 'hull');
		this.face([pts[1], pts[3], pts[7], pts[5]], centre, 'hull');
	}
}

racer.HullBuilder.prototype.done = function()
{
	this.g.computeBoundingSphere();
	return this.g;
}

racer.HullBuilder.HULLS = {
	phantom: function(b)
	{
		b.loft(0, [[-3.1, 1.05, 0.95, 0.45], [-1, 1.1, 1.25, 0.55], [1.4, 1, 0.8, 0.38], [3.9, 0.8, 0.12, 0.08]], 'paint');
		b.loft(0, [[-1.1, 1.62, 0.3, 0.12], [-0.1, 1.68, 0.42, 0.24], [1.6, 1.32, 0.16, 0.08]], 'glow', 'glow');
		b.plate([[0.8, 1.05, 2.1], [3.3, 0.72, -3.3], [2.2, 0.85, -2.5], [0.8, 1.1, -3]], 0.14, 'paint');
		b.fin(1.1, 1.2, -3, 1.6, 1.15, 0.65, 'dark');
	},
	magnet: function(b)
	{
		b.loft(0, [[-3.1, 1.05, 0.95, 0.75], [-1.6, 1.15, 1.3, 0.85], [0.3, 1.05, 0.95, 0.6], [1.1, 0.95, 0.4, 0.3]], 'paint');
		b.loft(0, [[-1.2, 1.95, 0.35, 0.12], [-0.4, 1.95, 0.45, 0.22], [0.7, 1.55, 0.25, 0.1]], 'glow', 'glow');
		[-1.75, 1.75].forEach(function(x)
		{
			b.loft(x, [[-2.4, 0.95, 0.4, 0.4], [-0.8, 0.95, 0.62, 0.5], [2.4, 0.9, 0.5, 0.38], [2.7, 0.9, 0.5, 0.38]], 'paint');
			b.loft(x, [[2.7, 0.9, 0.52, 0.4], [3.5, 0.9, 0.42, 0.32]], 'hull', 'hull');
		});
		b.plate([[0.8, 1.05, -0.4], [1.6, 1, -0.6], [1.6, 1, -1.9], [0.8, 1.1, -2.1]], 0.35, 'dark');
	},
	titan: function(b)
	{
		b.loft(0, [[-3.2, 1.1, 1.35, 0.9], [-1, 1.2, 1.75, 1.05], [1.4, 1.05, 1.45, 0.8], [2.7, 0.85, 0.95, 0.5]], 'paint');
		b.loft(0, [[-0.9, 2.2, 0.55, 0.15], [0, 2.2, 0.62, 0.25], [1.3, 1.8, 0.4, 0.12]], 'glow', 'glow');
		[-2.5, 2.5].forEach(function(x) { b.loft(x, [[-2.9, 1, 0.6, 0.7], [-2, 1, 0.8, 0.85], [0.6, 0.95, 0.8, 0.8], [1.6, 0.85, 0.5, 0.45]], 'hull'); });
		b.plate([[0, 0.95, 3.5], [1.9, 0.9, 2.5], [2.3, 0.95, 1.5], [0, 1.05, 2.2]], 0.45, 'dark');
		b.plate([[1.4, 1.75, 0.8], [2.6, 1.6, 0.2], [2.6, 1.6, -2], [1.4, 1.8, -2.4]], 0.25, 'paint');
	},
	surge: function(b)
	{
		b.loft(0, [[-3.2, 1.05, 0.8, 0.65], [-1.5, 1.1, 0.95, 0.7], [1, 1.05, 0.55, 0.42], [4.1, 0.95, 0.08, 0.08]], 'paint');
		b.loft(0, [[-0.7, 1.72, 0.25, 0.1], [0.1, 1.68, 0.34, 0.2], [1.5, 1.35, 0.14, 0.08]], 'glow', 'glow');
		b.hoop(1.05, -1.7, 2.05, 0.26, 'paint');
		b.hoop(1.05, 0.1, 1.55, 0.2, 'glow');
		b.plate([[0.7, 1.05, -0.9], [2.3, 0.95, -1.4], [2.3, 0.95, -2.1], [0.7, 1.05, -2.5]], 0.18, 'dark');
		b.fin(0.35, 1.6, -3.1, 1.5, 1.1, 0.25, 'paint');
	}
};

/** The parts bought upgrades add, on any hull. */
racer.HullBuilder.kit = function(tier)
{
	var b = new racer.HullBuilder();
	if(tier >= 1) b.fin(1.5, 1.35, -3.3, 1.3, 0.95, 0.5, 'hull');
	if(tier >= 2) [-2.75, 2.75].forEach(function(x)
	{
		b.loft(x, [[-1.4, 0.72, 0.3, 0.26], [0.3, 0.72, 0.3, 0.26], [0.5, 0.72, 0.14, 0.13], [2, 0.72, 0.14, 0.13]], 'hull');
		b.loft(x, [[2, 0.72, 0.2, 0.18], [2.3, 0.72, 0.2, 0.18]], 'glow', 'glow');
	});
	if(tier >= 3)
	{
		b.plate([[0.5, 0.75, 3], [1.9, 0.72, 2], [1.9, 0.72, 1.6], [0.5, 0.75, 2.2]], 0.1, 'glow');
		b.plate([[2.1, 1.05, -0.6], [2.3, 1.05, -0.6], [2.3, 1.05, -3.1], [2.1, 1.05, -3.1]], 0.12, 'glow');
	}
	return b.done();
}

/** Paint, bare metal, dark metal and lights, side by side. */
racer.HullBuilder.texture = function(color)
{
	var c = document.createElement('canvas');
	c.width = c.height = 256;
	var ctx = c.getContext('2d'), hex = '#' + ('000000' + color.toString(16)).slice(-6), i;

	function band(x, w, fill, lines)
	{
		ctx.fillStyle = fill;
		ctx.fillRect(x, 0, w, 256);
		ctx.strokeStyle = lines;
		ctx.lineWidth = 2;
		for(i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x, 14 + i * 30); ctx.lineTo(x + w, 14 + i * 30 + (i % 2 ? 6 : 0)); ctx.stroke(); }
	}
	band(0, 103, hex, 'rgba(0,0,0,0.45)');
	ctx.fillStyle = 'rgba(255,255,255,0.85)';
	ctx.fillRect(14, 0, 6, 256);
	ctx.fillRect(82, 0, 6, 256);
	band(103, 76, '#c9d3da', 'rgba(40,55,70,0.6)');
	band(179, 42, '#2a3540', 'rgba(0,0,0,0.6)');
	ctx.fillStyle = '#6fe4ff';
	ctx.fillRect(221, 0, 35, 256);

	var t = new THREE.Texture(c);
	t.needsUpdate = true;
	return t;
}

/** Bakes simple light into a hull, for the quality levels that have no lights. */
racer.HullBuilder.shade = function(g)
{
	g.faces.forEach(function(f)
	{
		var k = Math.max(0.35, Math.min(1, 0.68 + 0.36 * f.normal.y + 0.12 * f.normal.x)), c = new THREE.Color();
		c.setRGB(k, k, k);
		f.vertexColors = [c, c, c];
	});
	return g;
}

/**
 * Makes the visible ship. Returns {mesh, parts}: parts are drawn with the mesh but have
 * to be shown and hidden along with it.
 * @param make(geometry, material, parent) adds a mesh to the scene
 * @param scout {geometry, material} the Ferro model, which comes from files
 */
racer.HullBuilder.build = function(id, color, tier, quality, make, scout)
{
	function flat(color4)
	{
		return function(ctx) { ctx.fillStyle = color4; ctx.fillRect(0, 0, 4, 4); };
	}
	function plain(color4)
	{
		var c = document.createElement('canvas');
		c.width = c.height = 4;
		flat(color4)(c.getContext('2d'));
		var t = new THREE.Texture(c);
		t.needsUpdate = true;
		return t;
	}

	var texture = racer.HullBuilder.texture(color), material;
	if(quality < 2) material = new THREE.MeshBasicMaterial({map: texture, vertexColors: THREE.VertexColors});
	else material = racer.Utils.createNormalMaterial({
		diffuse: texture,
		specular: plain('#8a929c'),
		normal: plain('rgb(128,128,255)'),
		ambient: 0x606468,
		shininess: 40,
		metal: false,
		perPixel: false
	});

	function finish(g) { return quality < 2 ? racer.HullBuilder.shade(g) : g; }

	var hull = racer.HullBuilder.HULLS[id], mesh, parts = [];
	if(hull)
	{
		var b = new racer.HullBuilder();
		hull(b);
		mesh = make(finish(b.done()), material, null);
	}
	else mesh = make(scout.geometry, scout.material, null);

	if(tier > 0) parts.push(make(finish(racer.HullBuilder.kit(tier)), material, mesh));
	return {mesh: mesh, parts: parts};
}
