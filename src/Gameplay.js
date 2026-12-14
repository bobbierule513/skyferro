var racer = racer || {};

racer.Gameplay = function(opts)
{
	this.startDelay = opts.hud == null ? 0 : 1000;
	this.countDownDelay = opts.hud == null ? 1000 : 1500;

	this.active = false;
	this.timer = new racer.Timer();
	this.step = 0;

	this.hud = opts.hud;
	this.shipControls = opts.shipControls;
	this.track = opts.track;
	this.analyser = opts.analyser;
	this.pixelRatio = opts.pixelRatio;

	this.previousCheckPoint = -1;

	this.results = {
		FINISH: 1,
		DESTROYED: 2,
		NONE: -1
	};
	this.result = this.results.NONE;

	this.lap = 1;
	this.maxLaps = 3;
	this.finishTime = null;
	this.onFinish = opts.onFinish == undefined ? function(){} : opts.onFinish;
}

racer.Gameplay.prototype.start = function()
{
	this.finishTime = null;
	this.lap = 1;

	this.shipControls.reset(this.track.spawn, this.track.spawnRotation);
	this.shipControls.active = false;

	this.previousCheckPoint = this.track.checkpoints.start;

	this.active = true;
	this.step = 0;
	this.timer.start();
	if(this.hud != null)
	{
		this.hud.resetTime();
		this.hud.display("Get ready", 1);
		this.hud.updateLap(this.lap, this.maxLaps);
	}
}

racer.Gameplay.prototype.end = function(result)
{
	this.finishTime = this.timer.time.elapsed;
	this.timer.start();
	this.result = result;

	this.shipControls.active = false;

	if(result == this.results.FINISH)
	{
		if(this.hud != null) this.hud.display("Finish");
		this.step = 100;
	}
	else if(result == this.results.DESTROYED)
	{
		if(this.hud != null) this.hud.display("Destroyed");
		this.step = 100;
	}
}

racer.Gameplay.prototype.update = function()
{
	if(!this.active) return;

	this.timer.update();
	
	if(this.step == 0 && this.timer.time.elapsed >= this.countDownDelay+this.startDelay)
	{
		if(this.hud != null) this.hud.display("3");
		this.step = 1;
	}
	else if(this.step == 1 && this.timer.time.elapsed >= 2*this.countDownDelay+this.startDelay)
	{
		if(this.hud != null) this.hud.display("2");
		this.step = 2;
	}
	else if(this.step == 2 && this.timer.time.elapsed >= 3*this.countDownDelay+this.startDelay)
	{
		if(this.hud != null) this.hud.display("1");
		this.step = 3;
	}
	else if(this.step == 3 && this.timer.time.elapsed >= 4*this.countDownDelay+this.startDelay)
	{
		if(this.hud != null) this.hud.display("Go", 0.5);
		this.step = 4;
		this.timer.start();
		this.shipControls.active = true;
	}
	else if(this.step == 4)
	{
		this.updateRace();
	}
	else if(this.step == 100 && this.timer.time.elapsed >= 2000)
	{
		this.active = false;
		this.onFinish.call(this);
	}
}

racer.Gameplay.prototype.updateRace = function()
{
	if(this.hud != null) this.hud.updateTime(this.timer.getElapsedTime());

	var cp = this.checkPoint();

	if(cp == this.track.checkpoints.start && this.previousCheckPoint == this.track.checkpoints.last)
	{
		this.previousCheckPoint = cp;

		if(this.lap == this.maxLaps)
		{
			this.end(this.results.FINISH);
		}
		else
		{
			this.lap++;

			if(this.hud != null)
			{
				this.hud.updateLap(this.lap, this.maxLaps);
				if(this.lap == this.maxLaps) this.hud.display("Final lap", 0.5);
			}
		}
	}
	else if(cp != -1 && cp != this.previousCheckPoint)
	{
		this.previousCheckPoint = cp;
	}

	if(this.shipControls.destroyed == true)
	{
		this.end(this.results.DESTROYED);
	}
}

racer.Gameplay.prototype.checkPoint = function()
{
	var x = Math.round(this.analyser.pixels.width/2 + this.shipControls.dummy.position.x * this.pixelRatio);
	var z = Math.round(this.analyser.pixels.height/2 + this.shipControls.dummy.position.z * this.pixelRatio);

	var color = this.analyser.getPixel(x, z);

	if(color.r == 255 && color.g == 255 && color.b < 250)
		return color.b;
	else
		return -1;
}
