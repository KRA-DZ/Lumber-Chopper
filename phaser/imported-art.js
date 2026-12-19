import { sprite } from "../pixel-art.js";

export const IMPORTED_ASSETS = [
  "tent",
  "shop",
  "merchant",
  "spruce",
  "birch",
  "campfire",
];

// The PNGs are kept at export resolution in src/assets. Rasterize them once into
// the same native pixel grid/atlas as the existing game, never on every frame.
export function applyImportedArt(scene, art) {
  const pack = scene.registry.get("importedPack");
  if (!pack) return art;
  function fit(name, size, dimension = "width", scale = 1) {
    const info = pack.manifest.assets[name],
      image = pack.images[name];
    const factor =
      (size / (dimension === "width" ? info.width : info.height)) * scale;
    const width = Math.round(info.width * factor),
      height = Math.round(info.height * factor);
    return sprite(
      width,
      height,
      Math.round(width * info.anchor.x),
      Math.round(height * info.anchor.y),
      (p) => p.g.drawImage(image, 0, 0, width, height),
    );
  }
  const s = art.sprites;
  s.merchantTent = fit("shop",112);
  s.oldTent = fit("tent",112);
  art.style = "generated-camp-png";
  art.importedSource = pack.manifest.source.sha256;
  return art;
}
