var racer = racer || {};

/**
 * Loads an image and gives access to its pixels.
 * Used to read the track's collision and height maps.
 * @param {string} path
 * @param {Function} callback called once the image is loaded
 */
racer.ImageData = function(path, callback)
{
	var self = this;

	this.pixels = null;
	this.loaded = false;

	var image = new Image();
	image.onload = function()
	{
		var canvas = document.createElement('canvas');
		canvas.width = image.width;
		canvas.height = image.height;

		var context = canvas.getContext('2d');
		context.drawImage(image, 0, 0);

		self.pixels = context.getImageData(0, 0, canvas.width, canvas.height);
		self.loaded = true;

		if(callback) callback.call(self);
	};
	image.crossOrigin = "anonymous";
	image.src = path;
}

/** RGBA at integer pixel coordinates. Transparent black when out of bounds. */
racer.ImageData.prototype.getPixel = function(x, y)
{
	var p = this.pixels;

	if(p == null || x < 0 || y < 0 || x >= p.width || y >= p.height)
		return {r: 0, g: 0, b: 0, a: 0};

	var i = (y * p.width + x) * 4;
	return {
		r: p.data[i],
		g: p.data[i + 1],
		b: p.data[i + 2],
		a: p.data[i + 3]
	};
}

/** RGBA at float coordinates, bilinearly interpolated. */
racer.ImageData.prototype.getPixelBilinear = function(fx, fy)
{
	var x = Math.floor(fx);
	var y = Math.floor(fy);
	var rx = fx - x - 0.5;
	var ry = fy - y - 0.5;
	var ax = Math.abs(rx);
	var ay = Math.abs(ry);
	var dx = rx < 0 ? -1 : 1;
	var dy = ry < 0 ? -1 : 1;

	var c = this.getPixel(x, y);
	var cx = this.getPixel(x + dx, y);
	var cy = this.getPixel(x, y + dy);
	var cxy = this.getPixel(x + dx, y + dy);

	function mix(k)
	{
		return (1 - ay) * ((1 - ax) * c[k] + ax * cx[k]) + ay * ((1 - ax) * cy[k] + ax * cxy[k]);
	}

	return {r: mix('r'), g: mix('g'), b: mix('b'), a: mix('a')};
}

/** Height value packed into RGB (R + G*255 + B*255*255), bilinearly interpolated. */
racer.ImageData.prototype.getPixelFBilinear = function(fx, fy)
{
	var c = this.getPixelBilinear(fx, fy);
	return c.r + c.g * 255 + c.b * 255 * 255;
}
