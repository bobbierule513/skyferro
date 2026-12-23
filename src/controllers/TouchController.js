var racer = racer || {};
racer.controllers = racer.controllers || {};

/**
 * Virtual stick (left side) plus buttons (everywhere else) for touch devices.
 * @param {EventTarget} dom element that listens to touch events
 * @param {number} stickMargin width in px of the stick area, from the left
 * @param {Function} buttonCallback called with (pressed, touch, event) for non-stick touches
 */
racer.controllers.TouchController = function(dom, stickMargin, buttonCallback, signal)
{
	this.stickMargin = stickMargin;
	this.buttonCallback = buttonCallback;

	this.active = true;
	this.stickID = -1;
	this.stickStartPos = {x: 0, y: 0};
	this.stickVector = {x: 0, y: 0};

	// Not passive: touchMove calls preventDefault to stop the page scrolling.
	dom.addEventListener('touchstart', this.touchStart.bind(this), {signal: signal});
	dom.addEventListener('touchmove', this.touchMove.bind(this), {passive: false, signal: signal});
	dom.addEventListener('touchend', this.touchEnd.bind(this), {signal: signal});
}

racer.controllers.TouchController.isCompatible = function()
{
	return 'ontouchstart' in document.documentElement;
}

racer.controllers.TouchController.prototype.touchStart = function(event)
{
	if(!this.active) return;

	for(var i = 0; i < event.changedTouches.length; i++)
	{
		var touch = event.changedTouches[i];

		if(this.stickID < 0 && touch.clientX < this.stickMargin)
		{
			this.stickID = touch.identifier;
			this.stickStartPos = {x: touch.clientX, y: touch.clientY};
			this.stickVector = {x: 0, y: 0};
		}
		else this.buttonCallback(true, touch, event);
	}
}

racer.controllers.TouchController.prototype.touchMove = function(event)
{
	if(!this.active) return;
	event.preventDefault();

	for(var i = 0; i < event.changedTouches.length; i++)
	{
		var touch = event.changedTouches[i];

		if(this.stickID === touch.identifier && touch.clientX < this.stickMargin)
		{
			this.stickVector = {
				x: touch.clientX - this.stickStartPos.x,
				y: touch.clientY - this.stickStartPos.y
			};
			break;
		}
	}
}

racer.controllers.TouchController.prototype.touchEnd = function(event)
{
	if(!this.active) return;

	for(var i = 0; i < event.changedTouches.length; i++)
	{
		var touch = event.changedTouches[i];

		if(this.stickID === touch.identifier)
		{
			this.stickID = -1;
			this.stickVector = {x: 0, y: 0};
			break;
		}
		else this.buttonCallback(false, touch, event);
	}
}
