var racer = racer || {};

/**
 * Physics of one ship. The player's ship reads the keyboard, touch or gamepad;
 * rivals set `key` and `steer` themselves (opts.rival).
 */
racer.ShipControls = function(ctx, opts)
{
	opts = opts || {};

	this.rival = !!opts.rival;
	this.active = true;
	this.destroyed = false;
	this.falling = false;

	this.mesh = null;

	this.epsilon = 0.00000001;
	this.zero = new THREE.Vector3(0,0,0);

	// Handling. Game.tweakShipControls sets the values for the chosen difficulty.
	this.airResist = 0.02;
	this.airDrift = 0.1;
	this.thrust = 0.02;
	this.airBrake = 0.02;
	this.maxSpeed = 7.0;
	this.boosterSpeed = this.maxSpeed * 0.2;
	this.boosterDecay = 0.01;
	this.angularSpeed = 0.005;
	this.airAngularSpeed = 0.0065;
	this.driftLerp = 0.35;
	this.angularLerp = 0.35;
	this.rollAngle = 0.6;
	this.rollLerp = 0.08;

	// Walls
	this.repulsionRatio = 0.5;
	this.repulsionCap = 2.5;
	this.repulsionLerp = 0.1;
	this.repulsionVScale = 4.0;
	this.repulsionForce = new THREE.Vector3();
	this.repulsionVLeft = new THREE.Vector3(1,0,0);
	this.repulsionVRight = new THREE.Vector3(-1,0,0);
	this.collisionSpeedDecrease = 0.8;
	this.collisionSpeedDecreaseCoef = 0.8;
	this.collision = {front: false, left: false, right: false};

	this.maxShield = 1.0;
	this.shieldDamage = 0.25;

	// State
	this.movement = new THREE.Vector3(0,0,0);
	this.currentVelocity = new THREE.Vector3();
	this.previousPosition = new THREE.Vector3();
	this.quaternion = new THREE.Quaternion();
	this.roll = 0.0;
	this.rollAxis = new THREE.Vector3();
	this.drift = 0.0;
	this.speed = 0.0;
	this.boost = 0.0;   // from the pads on the track, fades slowly
	this.burst = 0.0;   // from abilities, fades quickly
	this.shield = 1.0;
	this.angular = 0.0;
	this.steer = 0.0;   // -1 right .. 1 left

	// Set by the race and its effects
	this.speedFactor = 1.0;
	this.damageFactor = 1.0;
	this.invulnerable = false;
	this.reversed = false; // steering
	this.inverted = false; // shown upside down
	this.wallWait = 0;
	this.flip = 0.0;

	this.dummy = new THREE.Object3D();
	this.dummy.useQuaternion = true;

	this.collisionMap = null;
	this.collisionPixelRatio = 1.0;
	this.heightMap = null;
	this.heightPixelRatio = 1.0;
	this.heightBias = 0.0;
	this.heightLerp = 0.4;
	this.heightScale = 1.0;

	this.gradient = 0.0;
	this.gradientTarget = 0.0;
	this.gradientLerp = 0.05;
	this.gradientScale = 4.0;
	this.gradientVector = new THREE.Vector3(0,0,5);
	this.gradientAxis = new THREE.Vector3(1,0,0);

	this.tilt = 0.0;
	this.tiltTarget = 0.0;
	this.tiltLerp = 0.05;
	this.tiltScale = 4.0;
	this.tiltVector = new THREE.Vector3(5,0,0);
	this.tiltAxis = new THREE.Vector3(0,0,1);

	this.fallVector = new THREE.Vector3(0,-14,0);

	this.key = {
		forward: false,
		left: false,
		right: false,
		ltrigger: false,
		rtrigger: false,
		boost: false,
		item: false,
		power: false,
		fuse: false,
		drift: false
	};
	this.lastSide = 0;

	this.touchController = null;
	this.gamepadController = null;

	if(!this.rival) this.listen(ctx);
};

racer.ShipControls.KEYS = {
	ArrowUp: 'forward',
	ArrowLeft: 'left',
	ArrowRight: 'right',
	KeyQ: 'fuse',
	KeyA: 'ltrigger',
	KeyE: 'power',
	KeyD: 'rtrigger',
	Space: 'boost',
	KeyW: 'item'
};

// Done once per press. They stay set until the race has seen them, so a quick tap is never lost
racer.ShipControls.ONCE = {item: true, power: true, fuse: true};

racer.ShipControls.prototype.press = function(name, down)
{
	if(down || !racer.ShipControls.ONCE[name]) this.key[name] = down;
}

racer.ShipControls.prototype.listen = function(ctx)
{
	var self = this, dom = ctx.document;

	if((ctx.controlType == 1 || ctx.controlType == 3) && document.getElementById('touch-buttons'))
	{
		// Arrow buttons or tilt to steer. Thrust is automatic; the rest are on-screen buttons.
		this.touchController = new racer.controllers.TouchController(document.getElementById('touch-buttons'), ctx.controlType == 3, ctx.signal);
	}
	else if(ctx.controlType == 2 && racer.controllers.GamepadController.isCompatible())
	{
		this.gamepadController = new racer.controllers.GamepadController(function(pad)
		{
			if(pad.select) ctx.reset();
			self.key.forward = pad.acceleration;
			self.key.ltrigger = pad.ltrigger;
			self.key.rtrigger = pad.rtrigger;
			self.key.boost = pad.boost;
			self.press('item', pad.item);
			self.press('power', pad.power);
			self.press('fuse', pad.fuse);
		});
	}

	function set(event, down)
	{
		var name = racer.ShipControls.KEYS[event.code];
		if(!name || event.metaKey || event.ctrlKey || event.altKey) return; // leave browser shortcuts alone
		if(!(event.repeat && racer.ShipControls.ONCE[name])) self.press(name, down); // holding W must not fire the next pickup too
		event.preventDefault(); // stop Space and the arrows scrolling the page
	}

	dom.addEventListener('keydown', function(event) { set(event, true); }, {signal: ctx.signal});
	dom.addEventListener('keyup', function(event) { set(event, false); }, {signal: ctx.signal});
	window.addEventListener('blur', function() { self.releaseKeys(); }, {signal: ctx.signal});
}

racer.ShipControls.prototype.releaseKeys = function()
{
	for(var k in this.key) this.key[k] = false;
}

/** Only the player's ship makes noise. */
racer.ShipControls.prototype.sound = function(action, id)
{
	if(!this.rival) racer.Audio[action](id);
}

racer.ShipControls.prototype.control = function(threeMesh)
{
	this.mesh = threeMesh;
	this.dummy.position = this.mesh.position;
};

/** Puts the ship at a position, pointing along `heading`, at rest. */
racer.ShipControls.prototype.place = function(x, y, z, heading)
{
	this.movement.set(0,0,0);
	this.currentVelocity.set(0,0,0);
	this.repulsionForce.set(0,0,0);
	this.roll = 0.0;
	this.drift = 0.0;
	this.angular = 0.0;
	this.speed = 0.0;
	this.boost = 0.0;
	this.burst = 0.0;
	this.falling = false;
	this.collision.front = this.collision.left = this.collision.right = false;

	this.dummy.position.set(x, y, z);
	this.dummy.quaternion.set(0, Math.sin(heading / 2), 0, Math.cos(heading / 2));
	this.dummy.matrix.setPosition(this.dummy.position);
	this.dummy.matrix.setRotationFromQuaternion(this.dummy.quaternion);

	this.mesh.matrix.identity();
	this.mesh.applyMatrix(this.dummy.matrix);
}

racer.ShipControls.prototype.reset = function()
{
	this.shield = this.maxShield;
	this.destroyed = false;
	this.speedFactor = 1.0;
	this.damageFactor = 1.0;
	this.invulnerable = false;
	this.reversed = false;
	this.inverted = false;
	this.flip = 0.0;
	this.steer = 0.0;
	if(this.rival) this.releaseKeys();
}

racer.ShipControls.prototype.getHeading = function()
{
	return 2 * Math.atan2(this.dummy.quaternion.y, this.dummy.quaternion.w);
}

racer.ShipControls.prototype.damage = function(amount)
{
	if(this.invulnerable || this.destroyed) return;
	this.shield -= amount * this.damageFactor;
	if(this.shield <= 0.0) this.destroy();
}

racer.ShipControls.prototype.destroy = function()
{
	this.sound('play', 'destroyed');

	this.shield = 0.0;
	this.active = false;
	this.destroyed = true;
	this.collision.front = this.collision.left = this.collision.right = false;
}

/** Drops the ship off the track. The race puts it back. */
racer.ShipControls.prototype.fall = function()
{
	if(this.falling) return;
	this.active = false;
	this.falling = true;
	this.collision.front = this.collision.left = this.collision.right = false;
	this.sound('stop', 'boost');
}

racer.ShipControls.prototype.readSteering = function()
{
	var s = 0;

	if(this.rival) s = this.steer;
	else if(this.touchController != null)
	{
		s = this.touchController.steer();
		this.key.forward = true;
		// One drift button: it drifts the way you are steering, or last steered
		if(Math.abs(s) > 0.15) this.lastSide = s > 0 ? 1 : -1;
		this.key.ltrigger = !!this.key.drift && this.lastSide > 0;
		this.key.rtrigger = !!this.key.drift && this.lastSide < 0;
	}
	else if(this.gamepadController != null && this.gamepadController.updateAvailable())
		s = Math.abs(this.gamepadController.lstickx) > 0.1 ? -this.gamepadController.lstickx : 0;
	else s = (this.key.left ? 1 : 0) - (this.key.right ? 1 : 0);

	s = Math.max(-1, Math.min(1, s));
	this.steer = s;
	return this.reversed ? -s : s;
}

racer.ShipControls.prototype.update = function(dt)
{
	if(this.falling)
	{
		this.mesh.position.addSelf(this.fallVector);
		return;
	}

	this.movement.set(0,0,0);
	this.drift += (0.0 - this.drift) * this.driftLerp;
	this.angular += (0.0 - this.angular) * this.angularLerp * 0.5;

	var rollAmount = 0.0;
	var angularAmount = 0.0;

	if(this.active)
	{
		var steer = this.readSteering();
		angularAmount += steer * this.angularSpeed * dt;
		rollAmount -= steer * this.rollAngle;

		this.speed += (this.key.forward ? this.thrust : -this.airResist) * dt;

		// Air brakes: side is 1 for left, -1 for right
		var left = this.reversed ? this.key.rtrigger : this.key.ltrigger;
		var right = this.reversed ? this.key.ltrigger : this.key.rtrigger;

		for(var side = 1; side >= -1; side -= 2)
		{
			if(!(side > 0 ? left : right)) continue;

			angularAmount += side * this.airAngularSpeed * (steer * side > 0.2 ? 1 : 0.5) * dt;
			this.speed -= this.airBrake * dt;
			this.drift += (side * this.airDrift - this.drift) * this.driftLerp;
			this.movement.x += this.speed * this.drift * dt;
			if(this.drift * side > 0.0) this.movement.z -= this.speed * Math.abs(this.drift) * dt;
			rollAmount -= side * this.rollAngle * 0.7;
		}
	}

	else this.speed *= Math.pow(0.97, dt); // coast to a stop

	this.angular += (angularAmount - this.angular) * this.angularLerp;

	var top = this.maxSpeed * this.speedFactor;
	if(this.speed > top) this.speed = Math.max(top, this.speed - 0.06 * dt);
	this.speed = Math.max(0.0, this.speed);

	this.burst = Math.max(0, this.burst - 0.035 * dt);
	this.movement.z += (this.speed + this.burst) * dt;

	if(!this.repulsionForce.isZero())
	{
		if(this.repulsionForce.z != 0.0) this.movement.z = 0;
		this.movement.addSelf(this.repulsionForce);
		this.repulsionForce.lerpSelf(this.zero, dt > 1.5 ? this.repulsionLerp*2 : this.repulsionLerp);
	}

	this.previousPosition.copy(this.dummy.position);

	this.boosterCheck(dt);

	this.dummy.translateX(this.movement.x);
	this.dummy.translateZ(this.movement.z);

	this.heightCheck(dt);
	this.dummy.translateY(this.movement.y);

	this.currentVelocity.copy(this.dummy.position).subSelf(this.previousPosition);

	this.collisionCheck(dt);

	this.quaternion.set(0, this.angular, 0, 1).normalize();
	this.dummy.quaternion.multiplySelf(this.quaternion);

	this.dummy.matrix.setPosition(this.dummy.position);
	this.dummy.matrix.setRotationFromQuaternion(this.dummy.quaternion);

	this.pose(rollAmount);
};

/** Leans the visible ship. Has no effect on the physics. */
racer.ShipControls.prototype.pose = function(rollAmount)
{
	this.mesh.matrix.identity();

	var d = (this.gradientTarget - this.gradient) * this.gradientLerp;
	if(Math.abs(d) > this.epsilon) this.gradient += d;
	if(Math.abs(this.gradient) > this.epsilon)
	{
		this.gradientAxis.set(1,0,0);
		this.mesh.matrix.rotateByAxis(this.gradientAxis, this.gradient);
	}

	d = (this.tiltTarget - this.tilt) * this.tiltLerp;
	if(Math.abs(d) > this.epsilon) this.tilt += d;
	if(Math.abs(this.tilt) > this.epsilon)
	{
		this.tiltAxis.set(0,0,1);
		this.mesh.matrix.rotateByAxis(this.tiltAxis, this.tilt);
	}

	d = (rollAmount - this.roll) * this.rollLerp;
	if(Math.abs(d) > this.epsilon) this.roll += d;
	this.flip += ((this.inverted ? Math.PI : 0) - this.flip) * 0.08;
	if(Math.abs(this.roll) + this.flip > 0.0001)
	{
		this.rollAxis.set(0,0,1);
		this.mesh.matrix.rotateByAxis(this.rollAxis, this.roll + this.flip);
	}

	this.mesh.applyMatrix(this.dummy.matrix);
	this.mesh.updateMatrixWorld(true);
}

racer.ShipControls.prototype.mapX = function(map, ratio, x) { return map.pixels.width / 2 + x * ratio; }
racer.ShipControls.prototype.mapZ = function(map, ratio, z) { return map.pixels.height / 2 + z * ratio; }

racer.ShipControls.prototype.boosterCheck = function(dt)
{
	if(this.boost > 0)
	{
		this.boost = Math.max(0, this.boost - this.boosterDecay * dt);
		if(this.boost == 0) this.sound('stop', 'boost');
	}

	var x = Math.round(this.mapX(this.collisionMap, this.collisionPixelRatio, this.dummy.position.x));
	var z = Math.round(this.mapZ(this.collisionMap, this.collisionPixelRatio, this.dummy.position.z));
	var color = this.collisionMap.getPixel(x, z);

	if(this.active && color.r == 255 && color.g < 127 && color.b < 127)
	{
		if(this.boost < this.boosterSpeed * 0.9) this.sound('play', 'boost');
		this.boost = this.boosterSpeed;
	}

	this.movement.z += this.boost * dt;
}

racer.ShipControls.prototype.collisionCheck = function(dt)
{
	this.collision.left = false;
	this.collision.right = false;
	this.collision.front = false;

	var map = this.collisionMap;
	var x = Math.round(this.mapX(map, this.collisionPixelRatio, this.dummy.position.x));
	var z = Math.round(this.mapZ(map, this.collisionPixelRatio, this.dummy.position.z));
	var wall = map.getPixelBilinear(x, z).r;

	this.wallWait -= dt;

	if(wall >= 255) return;

	// One scrape lasts many frames: charge for it at intervals, not every frame
	if(this.wallWait <= 0)
	{
		var sr = this.getRealSpeed() / this.maxSpeed;
		this.damage(sr * sr * 0.55 * this.shieldDamage);
		this.sound('play', 'crash');
		this.wallWait = 14;
		if(this.onWall) this.onWall();
	}

	// Compare both sides to see where the wall is
	this.repulsionVLeft.set(1,0,0);
	this.repulsionVRight.set(-1,0,0);
	this.dummy.matrix.rotateAxis(this.repulsionVLeft);
	this.dummy.matrix.rotateAxis(this.repulsionVRight);
	this.repulsionVLeft.multiplyScalar(this.repulsionVScale);
	this.repulsionVRight.multiplyScalar(this.repulsionVScale);

	var lCol = map.getPixel(Math.round(x + this.repulsionVLeft.x), Math.round(z + this.repulsionVLeft.z)).r;
	var rCol = map.getPixel(Math.round(x + this.repulsionVRight.x), Math.round(z + this.repulsionVRight.z)).r;
	var amount = Math.max(0.8, Math.min(this.repulsionCap, this.speed * this.repulsionRatio));

	if(rCol > lCol)
	{
		this.repulsionForce.x -= amount;
		this.collision.left = true;
	}
	else if(rCol < lCol)
	{
		this.repulsionForce.x += amount;
		this.collision.right = true;
	}
	else
	{
		this.repulsionForce.z -= amount * 4;
		this.collision.front = true;
		this.speed = 0;
	}

	// Off the track altogether
	if(rCol < 128 && lCol < 128 && map.getPixel(x + 2, z + 2).r < 128) this.fall();

	this.speed *= this.collisionSpeedDecrease;
	this.speed *= (1 - this.collisionSpeedDecreaseCoef * (1 - wall / 255));
	this.burst *= 0.5;
	if(this.boost > 0)
	{
		this.boost = 0;
		this.sound('stop', 'boost');
	}
}

racer.ShipControls.prototype.heightAt = function(x, z)
{
	return this.heightMap.getPixelFBilinear(
		this.mapX(this.heightMap, this.heightPixelRatio, x),
		this.mapZ(this.heightMap, this.heightPixelRatio, z)
	) / this.heightScale + this.heightBias;
}

racer.ShipControls.prototype.heightCheck = function(dt)
{
	var OUT = 16777; // white on the height map: no track here
	var p = this.dummy.position;
	var height = this.heightAt(p.x, p.z);

	if(height < OUT)
	{
		var delta = height - p.y;
		this.movement.y += delta > 0 ? delta : delta * this.heightLerp;
	}

	// Nose up or down
	this.gradientVector.set(0,0,5);
	this.dummy.matrix.rotateAxis(this.gradientVector);
	this.gradientVector.addSelf(p);
	var ahead = this.heightAt(this.gradientVector.x, this.gradientVector.z);
	if(ahead < OUT) this.gradientTarget = -Math.atan2(ahead - height, 5.0) * this.gradientScale;

	// Banking; if the left side is off the map, use the right
	this.tiltVector.set(5,0,0);
	this.dummy.matrix.rotateAxis(this.tiltVector);
	this.tiltVector.addSelf(p);
	var side = this.heightAt(this.tiltVector.x, this.tiltVector.z);
	if(side >= OUT)
	{
		this.tiltVector.subSelf(p).multiplyScalar(-1).addSelf(p);
		side = this.heightAt(this.tiltVector.x, this.tiltVector.z);
	}
	if(side < OUT) this.tiltTarget = Math.atan2(side - height, 5.0) * this.tiltScale;
};

racer.ShipControls.prototype.getRealSpeed = function(scale)
{
	return Math.round((this.speed + this.boost + this.burst) * (scale == undefined ? 1 : scale));
};

racer.ShipControls.prototype.getSpeedRatio = function()
{
	return (this.speed + this.boost + this.burst) / this.maxSpeed;
};

racer.ShipControls.prototype.getRealSpeedRatio = function()
{
	return Math.min(1, this.getSpeedRatio());
};

racer.ShipControls.prototype.getBoostRatio = function()
{
	return Math.min(1.3, (this.boost + this.burst) / this.boosterSpeed);
};

racer.ShipControls.prototype.getShieldRatio = function()
{
	return Math.max(0, this.shield / this.maxShield);
};

racer.ShipControls.prototype.getShield = function(scale)
{
	return Math.round(Math.max(0, this.shield) * (scale == undefined ? 1 : scale));
};
