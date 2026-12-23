var racer = racer || {};

racer.CameraChase = function(opts)
{
	this.dir = new THREE.Vector3(0,0,1);
	this.up = new THREE.Vector3(0,1,0);
	this.target = new THREE.Vector3();
	this.speedOffset = 0;
	this.speedOffsetMax = 10;

	this.camera = opts.camera;
	this.fov = this.camera.fov;
	this.kick = 0;
	this.focus = null;
	this.glance = 0;
	this.point = new THREE.Vector3();
	this.reach = new THREE.Vector3();
	this.targetObject = opts.target;
	this.cameraCube = opts.cameraCube == undefined ? null : opts.cameraCube;

	this.yoffset = opts.yoffset == undefined ? 8.0 : opts.yoffset;
	this.zoffset = opts.zoffset == undefined ? 10.0 : opts.zoffset;
	this.viewOffset = opts.viewOffset == undefined ? 10.0 : opts.viewOffset;
}

racer.CameraChase.prototype.update = function(dt, ratio, burst)
{
	this.dir.set(0,0,1);
	this.up.set(0,1,0);

	this.targetObject.matrix.rotateAxis(this.up);
	this.targetObject.matrix.rotateAxis(this.dir);

	this.speedOffset += (this.speedOffsetMax*ratio - this.speedOffset) * Math.min(1, 0.3*dt);

	this.target.copy(this.targetObject.position);
	this.target.subSelf(this.dir.multiplyScalar(this.zoffset + this.speedOffset));
	this.target.addSelf(this.up.multiplyScalar(this.yoffset));
	this.target.y += -this.up.y + this.yoffset;
	this.camera.position.copy(this.target);
	
	this.dir.normalize().multiplyScalar(this.viewOffset).addSelf(this.targetObject.position);

	// Glance towards something worth seeing, but never away from the road
	this.glance += ((this.focus ? 0.22 : 0) - this.glance) * 0.14;
	if(this.focus) this.point.copy(this.focus);
	if(this.glance > 0.01)
	{
		this.reach.sub(this.point, this.camera.position);
		if(this.reach.length() < 260) this.dir.lerpSelf(this.point, this.glance);
	}
	this.camera.lookAt(this.dir);

	// Widen the view while boosting
	this.kick += ((burst || 0) - this.kick) * Math.min(1, 0.12*dt);
	this.camera.fov = this.fov + 14 * this.kick - 26 * this.glance;
	this.camera.updateProjectionMatrix();

	if(this.cameraCube != null)
	{
		this.cameraCube.rotation.copy(this.camera.rotation);
		this.cameraCube.fov = this.camera.fov;
		this.cameraCube.updateProjectionMatrix();
	}
}
