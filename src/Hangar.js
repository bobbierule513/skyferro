var racer = racer || {};

/** The hangar's turning 3D ship. Has its own small renderer, separate from the race. */
racer.Hangar = function(holder)
{
	this.holder = holder;
	this.renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
	this.renderer.setClearColorHex(0x000000, 0);
	holder.appendChild(this.renderer.domElement);

	this.scene = new THREE.Scene();
	this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
	this.camera.position.set(0, 5.2, 15);
	this.camera.lookAt(new THREE.Vector3(0, 1, 0));
	this.scene.add(this.camera);
	this.ship = null;
	this.turn = 0.6;
	this.open = false;
	this.scout = null;
	this.wanted = null;

	var ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, 0.06, 4, 48), new THREE.MeshBasicMaterial({color: 0xff7a35}));
	ring.rotation.x = Math.PI / 2;
	ring.position.y = -0.5;
	this.scene.add(ring);

	var self = this, loader = new racer.Loader({onLoad: function()
	{
		self.scout = {geometry: loader.get('geometries', 'scout'), texture: loader.get('textures', 'scout')};
		if(self.wanted) self.show(self.wanted);
	}});
	loader.load({textures: {scout: 'textures/ships/scout/diffuse.jpg'}, geometries: {scout: 'geometries/ships/scout/scout.js'}});
}

/** look: {kind, skin, tier} */
racer.Hangar.prototype.show = function(look)
{
	this.wanted = look;
	if(look.kind == 'ferro' && !this.scout) return;

	var scene = this.scene, i;
	if(this.ship)
	{
		scene.remove(this.ship);
		this.ship = null;
	}
	var root = this.ship = new THREE.Object3D(), scout = null;
	if(look.kind == 'ferro')
	{
		racer.Skins.cache = {};
		scout = {geometry: this.scout.geometry, material: new THREE.MeshBasicMaterial({map: racer.Skins.texture(look.skin, this.scout.texture)})};
	}
	racer.HullBuilder.build(look.kind, racer.Skins.ships[look.skin].color, look.tier, 1, function(geometry, material, parent)
	{
		var m = new THREE.Mesh(geometry, material);
		(parent || root).add(m);
		return m;
	}, scout);
	scene.add(root);
}

racer.Hangar.prototype.start = function()
{
	var self = this, last = performance.now();
	if(this.open) return;
	this.open = true;
	(function frame()
	{
		if(!self.open) return;
		requestAnimationFrame(frame);
		var now = performance.now(), w = self.holder.clientWidth, h = self.holder.clientHeight;
		self.turn += Math.min(50, now - last) * 0.0006;
		last = now;
		if(w && h && (w != self.w || h != self.h))
		{
			self.w = w;
			self.h = h;
			self.renderer.setSize(w, h);
			self.camera.aspect = w / h;
			self.camera.updateProjectionMatrix();
		}
		if(self.ship)
		{
			self.ship.rotation.y = self.turn;
			self.ship.position.y = Math.sin(now * 0.0016) * 0.18;
		}
		self.renderer.render(self.scene, self.camera);
	})();
}

racer.Hangar.prototype.stop = function() { this.open = false; }
