var racer = racer || {};

/**
 * Race clock. Inactive until start() is called.
 */
racer.Timer = function()
{
	this.time = {
		start: 0,
		current: 0,
		previous: 0,
		elapsed: 0,
		delta: 0
	};
	this.active = false;
}

/** Starts or restarts the timer. */
racer.Timer.prototype.start = function()
{
	var now = Date.now();
	this.time.start = now;
	this.time.current = now;
	this.time.previous = now;
	this.time.elapsed = 0;
	this.time.delta = 0;
	this.active = true;
}

/** Call once per frame. */
racer.Timer.prototype.update = function()
{
	if(!this.active) return;

	var now = Date.now();
	this.time.current = now;
	this.time.elapsed = now - this.time.start;
	this.time.delta = now - this.time.previous;
	this.time.previous = now;
}

/** Elapsed time as {h, m, s, ms}. */
racer.Timer.prototype.getElapsedTime = function()
{
	return racer.Timer.msToTime(this.time.elapsed);
}

/** Splits milliseconds into {h, m, s, ms}. */
racer.Timer.msToTime = function(t)
{
	return {
		h: Math.floor(t / 3600000),
		m: Math.floor((t / 60000) % 60),
		s: Math.floor((t / 1000) % 60),
		ms: t % 1000
	};
}

/** Same as msToTime, with zero-padded strings. */
racer.Timer.msToTimeString = function(t)
{
	var time = racer.Timer.msToTime(t);
	return {
		h: String(time.h).padStart(2, '0'),
		m: String(time.m).padStart(2, '0'),
		s: String(time.s).padStart(2, '0'),
		ms: String(time.ms).padStart(4, '0')
	};
}
