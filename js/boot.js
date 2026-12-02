// Classic (non-module) script loaded in <head>: sets the theme before first paint.
(function () {
  var theme = 'auto';
  try { theme = JSON.parse(localStorage.getItem('sunny.prefs') || '{}').theme || 'auto'; } catch (e) {}
  if (theme === 'auto') theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
})();
