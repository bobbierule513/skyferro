var racer = racer || {};

/** Glowing ribbon left behind a ship. */
racer.Trail = function(scene, color, width)
{
	this.count = 26;
	this.step = 7;
	this.width = width || 0.7;
	this.color = new THREE.Color(color);
	this.points = [];

	var g = new THREE.Geometry(), i;
	for(i = 0; i < this.count; i++) g.vertices.push(new THREE.Vector3(), new THREE.Vector3());
	for(i = 1; i < this.count; i++)
	{
		var n = i * 2;
		var a = new THREE.Face3(n - 2, n - 1, n), b = new THREE.Face3(n - 1, n + 1, n);
		var c0 = this.fade(i - 1), c1 = this.fade(i);
		a.vertexColors = [c0, c0, c1];
		b.vertexColors = [c0, c1, c1];
		g.faces.push(a, b);
		g.faceVertexUvs[0].push([new THREE.UV(0,0), new THREE.UV(1,0), new THREE.UV(0,1)], [new THREE.UV(1,0), new THREE.UV(1,1), new THREE.UV(0,1)]);
	}
	g.dynamic = true;
	this.geometry = g;

	this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
		vertexColors: THREE.VertexColors,
		transparent: true,
		opacity: 0.45,
		blending: THREE.AdditiveBlending,
		depthWrite: false
	}));
	this.mesh.doubleSided = true;
	this.mesh.frustumCulled = false;
	scene.add(this.mesh);
}

racer.Trail.prototype.fade = function(i)
{
	var k = 1 - i / (this.count - 1);
	var c = new THREE.Color(0);
	c.setRGB(this.color.r * k * k, this.color.g * k * k, this.color.b * k * k);
	return c;
}

racer.Trail.prototype.reset = function()
{
	this.points = [];
}

/** @param boost 0..1, widens the trail while boosting */
racer.Trail.prototype.update = function(x, y, z, heading, boost)
{
	var p = this.points, last = p[1];

	if(p.length == 0 || Math.abs(p[0].x - x) + Math.abs(p[0].z - z) > 150) this.points = p = [{x: x, y: y, z: z, h: heading}];
	if(last == undefined || (last.x - x) * (last.x - x) + (last.z - z) * (last.z - z) > this.step * this.step)
		p.unshift({x: x, y: y, z: z, h: heading});
	else p[0] = {x: x, y: y, z: z, h: heading};
	if(p.length > this.count) p.length = this.count;

	var w = this.width * (1 + boost * 1.2);
	for(var i = 0; i < this.count; i++)
	{
		var q = p[Math.min(i, p.length - 1)], k = w * (1 - 0.6 * i / this.count);
		this.geometry.vertices[i * 2].set(q.x + Math.cos(q.h) * k, q.y, q.z - Math.sin(q.h) * k);
		this.geometry.vertices[i * 2 + 1].set(q.x - Math.cos(q.h) * k, q.y, q.z + Math.sin(q.h) * k);
	}
	this.geometry.verticesNeedUpdate = true;
}
