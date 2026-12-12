(function initSmartStockTheme() {
  try {
    var stored = window.localStorage.getItem('smartstock_theme');
    if (stored === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.remove('dark');
    }
  } catch {
    // Fallback safely to light default
  }
})();
