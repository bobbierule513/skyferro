(function()
{
	function $(id)
	{
		return document.getElementById(id);
	}

	function show(id) { $(id).style.display = 'block'; }
	function hide(id) { $(id).style.display = 'none'; }

	function init(controlType, quality, hud, godmode)
	{
		var game = new racer.Game({
			document: document,
			width: window.innerWidth,
			height: window.innerHeight,
			container: $('main'),
			overlay: $('overlay'),
			gameover: $('step-5'),
			quality: quality,
			difficulty: 0,
			hud: hud === 1,
			controlType: controlType,
			godmode: godmode,
			track: 'Cityscape'
		});
		window.game = game;

		game.load({
			onLoad: function()
			{
				game.init();
				hide('step-3');
				show('step-4');
				game.start();
			},
			onError: function(name)
			{
				console.error("Error loading " + name + ".");
			},
			onProgress: function(progress)
			{
				$('progressbar').style.width = (progress.loaded / progress.total * 100) + "%";
			}
		});
	}

	function hasWebGL()
	{
		try { return !!document.createElement('canvas').getContext('webgl'); }
		catch(e) { return false; }
	}

	// Menu settings. Each can be preset from the URL, e.g. ?quality=1
	var settings = {
		controlType: {label: 'Controls: ', values: ['KEYBOARD', 'TOUCH', 'GAMEPAD'], value: racer.Utils.isTouchDevice() ? 1 : 0},
		quality: {label: 'Quality: ', values: ['LOW', 'MID', 'HIGH', 'VERY HIGH'], value: 3},
		hud: {label: 'HUD: ', values: ['OFF', 'ON'], value: 1},
		godmode: {label: 'Godmode: ', values: ['OFF', 'ON'], value: 0}
	};

	Object.keys(settings).forEach(function(name)
	{
		var setting = settings[name];
		var element = $('s-' + name);
		var preset = Number(racer.Utils.getURLParameter(name));

		if(preset in setting.values) setting.value = preset;

		function render()
		{
			element.textContent = setting.label + setting.values[setting.value];
		}

		element.onclick = function()
		{
			setting.value = (setting.value + 1) % setting.values.length;
			render();
		};
		render();
	});

	$('step-2').onclick = function()
	{
		hide('step-2');
		show('step-3');
		init(settings.controlType.value, settings.quality.value, settings.hud.value, settings.godmode.value === 1);
	};

	$('step-5').onclick = function()
	{
		window.location.reload();
	};

	$('s-licenses').onclick = function()
	{
		fetch('CREDITS.md')
			.then(function(response) { return response.text(); })
			.then(function(text)
			{
				$('licenses-text').textContent = text;
				hide('step-1');
				show('licenses');
			});
	};

	// Opening the company site should not also close the page.
	$('company-notice').onclick = function(event)
	{
		event.stopPropagation();
	};

	$('licenses').onclick = function()
	{
		hide('licenses');
		show('step-1');
	};

	if(hasWebGL())
	{
		$('start').onclick = function()
		{
			hide('step-1');
			show('step-2');
			$('step-2').style.backgroundImage = "url(css/help-" + settings.controlType.value + ".png)";
		};
	}
	else $('start').textContent = 'WebGL is not supported!';
})();
