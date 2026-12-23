var racer = racer || {};
racer.controllers = racer.controllers || {};

/**
 * Steering on a phone: two big arrow buttons, or tilting the phone like a wheel.
 * A finger may slide from one arrow to the other without lifting.
 * In tilt mode the arrows stay on screen until the motion sensor answers,
 * so a phone without one (or a refused permission) can still steer.
 * @param {Element} root the #touch-buttons box; gets the class "tilt" once tilt works
 * @param {boolean} tilt steer by tilting
 */
racer.controllers.TouchController = function(root, tilt, signal)
{
	this.root = root;
	this.pad = root.querySelector('.tb-pad');
	this.arrows = this.pad.querySelectorAll('[data-steer]');
	this.active = true;
	this.touches = {};    // finger id -> its x
	this.target = 0;      // -1 right .. 1 left, as the ship reads it
	this.value = 0;
	this.last = 0;

	this.tilt = tilt;
	this.sensed = false;
	this.tiltValue = 0;
	this.flip = /iP(hone|ad|od)/.test(navigator.userAgent) ? -1 : 1; // corrected below from real readings

	var self = this, o = {passive: false, signal: signal};
	['touchstart', 'touchmove'].forEach(function(t) { self.pad.addEventListener(t, self.move.bind(self), o); });
	['touchend', 'touchcancel'].forEach(function(t) { self.pad.addEventListener(t, self.lift.bind(self), o); });

	root.classList.remove('tilt');
	if(tilt)
	{
		window.addEventListener('devicemotion', this.motion.bind(this), {signal: signal});
		window.addEventListener('deviceorientation', this.orientation.bind(this), {signal: signal});
	}
}

racer.controllers.TouchController.prototype.move = function(event)
{
	event.preventDefault();
	for(var i = 0; i < event.changedTouches.length; i++)
		this.touches[event.changedTouches[i].identifier] = event.changedTouches[i].clientX;
	this.aim();
}

racer.controllers.TouchController.prototype.lift = function(event)
{
	event.preventDefault();
	for(var i = 0; i < event.changedTouches.length; i++)
		delete this.touches[event.changedTouches[i].identifier];
	this.aim();
}

/** Left of the pad's middle steers left. Both sides held cancel out. */
racer.controllers.TouchController.prototype.aim = function()
{
	var box = this.pad.getBoundingClientRect(), mid = box.left + box.width / 2, left = false, right = false;
	for(var id in this.touches)
	{
		if(this.touches[id] < mid) left = true;
		else right = true;
	}
	this.target = (left ? 1 : 0) - (right ? 1 : 0);
	this.arrows[0].classList.toggle('on', left);
	this.arrows[1].classList.toggle('on', right);
}

/** Gravity in the phone's own axes. Some browsers report it upside down; the orientation event tells. */
racer.controllers.TouchController.prototype.orientation = function(e)
{
	if(e.beta == null) return;
	this.beta = e.beta;
}

racer.controllers.TouchController.prototype.motion = function(e)
{
	var g = e.accelerationIncludingGravity;
	if(!g || g.x == null) return;

	// The phone's top raised means gravity's reaction points to its top: y should then be positive.
	var lift = Math.sin((this.beta || 0) * Math.PI / 180);
	if(Math.abs(lift) > 0.4 && Math.abs(g.y) > 3) this.flip = (g.y > 0) == (lift > 0) ? 1 : -1;

	var ux = g.x * this.flip, uy = g.y * this.flip, uz = (g.z || 0) * this.flip;
	var a = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * Math.PI / 180;
	var sx = ux * Math.cos(a) - uy * Math.sin(a), sy = ux * Math.sin(a) + uy * Math.cos(a);

	// How far the screen's right edge has dipped, in degrees. Works upright, tilted back or flat.
	var roll = Math.atan2(sx, Math.sqrt(sy * sy + uz * uz)) * 180 / Math.PI;
	var DEAD = 2, FULL = 15;
	var t = Math.max(0, Math.min(1, (Math.abs(roll) - DEAD) / (FULL - DEAD))) * (roll < 0 ? -1 : 1);

	this.tiltValue += (t - this.tiltValue) * 0.45;
	if(!this.sensed)
	{
		this.sensed = true;
		this.root.classList.add('tilt');
	}
}

/** Called once a frame. Arrows ease in over about 0.15 s, so steering is firm but not twitchy. */
racer.controllers.TouchController.prototype.steer = function()
{
	var now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000);
	this.last = now;
	if(!this.active) return this.value = 0;
	if(this.tilt && this.sensed) return this.value = this.tiltValue;

	var d = this.target - this.value;
	var rate = (this.target == 0 || this.target * this.value < 0 ? 12 : 7) * dt; // let go faster than it builds
	this.value += Math.max(-rate, Math.min(rate, d));
	return this.value;
}

/** iPhones ask before giving the motion sensor; it must be asked from a tap. */
racer.controllers.TouchController.askPermission = function()
{
	[window.DeviceMotionEvent, window.DeviceOrientationEvent].forEach(function(E)
	{
		if(E && typeof E.requestPermission == 'function') E.requestPermission().catch(function() {});
	});
}
