# Photobauble

A browser-based spherical lithophane Christmas ornament generator. Upload a photo, adjust a few parameters, and download a 3D-printable STL file.

**[Try it live →](https://anotherlongname.github.io/photobauble/)**

![Photobauble UI](https://via.placeholder.com/800x400/0d0d1a/c8a84b?text=Photobauble)

## What is a lithophane?

A lithophane is a 3D relief that reveals an image when backlit. Dark pixels in your photo become thick walls that block light; bright pixels become thin walls that let light through. When you hang the printed ornament near a light source, your photo glows through it.

## Usage

1. Open the app
2. Upload a photo (JPG, PNG, etc.)
3. Adjust parameters:
   - **Outer Diameter** — overall size of the ornament (60–150 mm)
   - **Min Wall Thickness** — wall thickness at the brightest pixels (0.8–2.0 mm)
   - **Max Wall Thickness** — wall thickness at the darkest pixels (2.0–6.0 mm)
   - **Hook Hole Diameter** — opening at the top for a hanging wire (3–8 mm)
   - **Resolution** — mesh detail level (Low for quick preview, High for final print)
4. Click **Generate Preview** to see the 3D model (drag to rotate)
5. Click **Download STL** to save the print file

## Print settings

| Setting | Recommendation |
|---|---|
| Material | White or natural translucent PLA or PETG |
| Layer height | 0.1–0.15 mm |
| Perimeters | 2–3 |
| Infill | 0% (it's already a hollow shell) |
| Supports | Not needed |

After printing, hang it near a lamp or use a small LED inside for the backlit effect.

## Image tips

- High-contrast photos work best — faces, landscapes, and simple compositions
- The image wraps around the full sphere equirectangularly (like a world map projection), so expect some distortion near the poles
- Square or portrait-oriented photos tend to fill the sphere more naturally than wide landscapes

## Hosting on GitHub Pages

1. Go to **Settings → Pages** in this repository
2. Set Source to the `main` branch, root `/`
3. The app will be live at `https://<your-username>.github.io/photobauble/`

No build step, no server, no dependencies to install — it's a plain static site.

## How it works

The geometry is a hollow sphere shell built from two concentric UV-sphere meshes:

- **Outer surface**: fixed at the specified radius
- **Inner surface**: offset inward by a thickness that varies per pixel (`dark → thick, light → thin`)
- The top is left open at the hook hole; the bottom is sealed
- All four seam edges (top rim, bottom rim, outer shell, inner shell) are stitched into a single watertight mesh suitable for FDM printing

Uses [Three.js r161](https://threejs.org/) for 3D preview and STL export, loaded via CDN — no npm or bundler required.

## License

MIT
