var racer = racer || {};

/**
 * What every ship can do besides steer:
 *  - burn shield for a boost, and win it back on the charge strips
 *  - slipstream: sit behind a ship to gain speed, then slingshot past
 *  - drift boost: corner on an air brake, then release it for a burst
 */
racer.Abilities = function(ship)
{
	this.ship = ship;
	this.boostSpeed = 2.6;
	this.boostCost = 0.0045;     // shield per frame
	this.boostReserve = 0.08;    // boosting stops here, so it can never destroy you by itself
	this.reset();
}

racer.Abilities.prototype.reset = function()
{
	this.draft = 0;
	this.drift = 0;
	this.boosting = false;
	this.charging = false;
	this.locked = 0;      // frames without boost (EMP)
	this.free = false;    // boosting costs nothing (daily twist)
	this.event = null;    // 'slingshot' or 'drift', for one frame
}

/** @param inWake whether another ship is just ahead; @param onStrip whether on a charge strip */
racer.Abilities.prototype.update = function(dt, inWake, onStrip)
{
	var ship = this.ship, key = ship.key;
	this.event = null;
	this.locked = Math.max(0, this.locked - dt);

	if(!ship.active)
	{
		this.boosting = this.charging = false;
		this.draft = this.drift = 0;
		return;
	}

	// Boost
	var floor = this.boosting ? this.boostReserve : this.boostReserve + 0.05;
	this.boosting = key.boost && this.locked == 0 && (this.free || ship.shield > floor);
	if(this.boosting)
	{
		ship.burst = Math.max(ship.burst, this.boostSpeed);
		if(!this.free) ship.shield = Math.max(this.boostReserve, ship.shield - this.boostCost * dt);
	}

	this.charging = onStrip && ship.shield < ship.maxShield;
	if(this.charging) ship.shield = Math.min(ship.maxShield, ship.shield + 0.012 * dt);

	// Emergency power: a nearly empty shield slowly recovers on its own
	else if(!this.boosting && ship.shield < 0.35) ship.shield += 0.0009 * dt;

	// Slipstream
	if(inWake) this.draft = Math.min(1, this.draft + dt / 60);
	else
	{
		if(this.draft > 0.6 && this.locked == 0)
		{
			ship.burst = Math.max(ship.burst, 2.4);
			this.event = 'slingshot';
			this.draft = 0;
		}
		this.draft = Math.max(0, this.draft - dt / 25);
	}

	// Drift boost
	var brake = key.ltrigger !== key.rtrigger;
	var turning = Math.abs(ship.steer) > 0.2 && ship.speed > ship.maxSpeed * 0.35;
	if(brake && turning) this.drift = Math.min(1, this.drift + dt / 65);
	else if(!brake)
	{
		if(this.drift > 0.35 && this.locked == 0)
		{
			ship.burst = Math.max(ship.burst, 1.4 + 1.6 * this.drift);
			this.event = 'drift';
		}
		this.drift = 0;
	}
}
