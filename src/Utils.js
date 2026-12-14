var racer = racer || {};

racer.Utils = {};

/** Creates a normal-mapped material from racer.Shaders ("normalV" per pixel, "normal" otherwise). */
racer.Utils.createNormalMaterial = function(opts)
{
	var ambient = opts.ambient == undefined ? 0x444444 : opts.ambient;
	var normalScale = opts.normalScale == undefined ? 1.0 : opts.normalScale;
	var reflectivity = opts.reflectivity == undefined ? 0.9 : opts.reflectivity;

	var shader = racer.Shaders[opts.perPixel ? "normalV" : "normal"];
	var uniforms = THREE.UniformsUtils.clone(shader.uniforms);

	uniforms["enableDiffuse"].value = true;
	uniforms["enableSpecular"].value = true;
	uniforms["enableReflection"].value = !!opts.cube;
	uniforms["tNormal"].texture = opts.normal;
	uniforms["tDiffuse"].texture = opts.diffuse;
	uniforms["tSpecular"].texture = opts.specular;
	uniforms["uAmbientColor"].value.setHex(ambient);
	uniforms["uAmbientColor"].value.convertGammaToLinear();
	uniforms["uNormalScale"].value = normalScale;

	if(opts.cube != undefined)
	{
		uniforms["tCube"].texture = opts.cube;
		uniforms["uReflectivity"].value = reflectivity;
	}

	var material = new THREE.ShaderMaterial({
		fragmentShader: shader.fragmentShader,
		vertexShader: shader.vertexShader,
		uniforms: uniforms,
		lights: true,
		fog: false
	});
	material.perPixel = true;
	material.metal = !!opts.metal;
	return material;
}

/** Value of a URL query parameter, or undefined. */
racer.Utils.getURLParameter = function(name)
{
	var value = new URLSearchParams(window.location.search).get(name);
	return value === null ? undefined : value;
}

racer.Utils.isTouchDevice = function()
{
	return ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
}
