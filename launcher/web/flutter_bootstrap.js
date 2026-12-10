{{flutter_js}}
{{flutter_build_config}}

_flutter.loader.load().catch(() => {
  globalThis.dispatchEvent(new Event('arcade-startup-error'));
});
