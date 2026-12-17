var racer = racer || {};
racer.controllers = racer.controllers || {};

/**
 * Reads the first connected gamepad.
 * @param {Function} buttonPressCallback called with this controller on every successful poll
 */
racer.controllers.GamepadController = function(buttonPressCallback)
{
	this.buttonPressCallback = buttonPressCallback;
	this.active = true;
}

racer.controllers.GamepadController.isCompatible = function()
{
	return 'getGamepads' in navigator;
}

/** Polls the gamepad. Returns true when one is connected. */
racer.controllers.GamepadController.prototype.updateAvailable = function()
{
	if(!this.active) return false;

	var gp = navigator.getGamepads()[0];
	if(!gp || !gp.buttons || !gp.axes) return false;

	function pressed(i)
	{
		return !!gp.buttons[i] && gp.buttons[i].pressed;
	}

	this.lstickx = gp.axes[0];
	this.acceleration = pressed(0);
	this.ltrigger = pressed(6);
	this.rtrigger = pressed(7);
	this.boost = pressed(1);
	this.item = pressed(2);
	this.select = pressed(8);

	this.buttonPressCallback(this);
	return true;
}
