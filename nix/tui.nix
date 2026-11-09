# Self-contained hii TUI, compiled by the same recipe as pnpm.
{ hiiNpmLib, ... }:
hiiNpmLib.buildPnpmPackage {
  dirs = [
    "ui-tui"
    "apps/shared"
    "scripts/build/tui.mjs"
    "scripts/build/freshness.mjs"
    "scripts/build/frontend-common.mjs"
  ];

  doCheck = false;

  buildPhase = ''
    runHook preBuild
    node scripts/build/tui.mjs --source "$PWD" --out "$TMPDIR/tui-product"
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib/hii-tui
    cp -r "$TMPDIR/tui-product/." $out/lib/hii-tui/
    runHook postInstall
  '';
}
