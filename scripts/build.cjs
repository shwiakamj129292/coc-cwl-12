const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const fontAwesome = path.join(root, "node_modules", "@fortawesome", "fontawesome-free");

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
fs.mkdirSync(path.join(dist, "assets"), { recursive: true });

const cssDir = path.join(dist, "vendor", "fontawesome", "css");
const fontsDir = path.join(dist, "vendor", "fontawesome", "webfonts");
fs.mkdirSync(cssDir, { recursive: true });
fs.copyFileSync(
  path.join(fontAwesome, "css", "all.min.css"),
  path.join(cssDir, "all.min.css")
);
fs.cpSync(path.join(fontAwesome, "webfonts"), fontsDir, { recursive: true });

execFileSync(process.execPath, [
  path.join(root, "node_modules", "tailwindcss", "lib", "cli.js"),
  "--input", path.join(root, "styles", "tailwind.css"),
  "--output", path.join(dist, "assets", "app.css"),
  "--minify"
], { cwd: root, stdio: "inherit" });

const tailwindCss = fs.readFileSync(path.join(dist, "assets", "app.css"), "utf8");
const fontAwesomeCss = ["fontawesome.min.css", "solid.min.css", "regular.min.css"]
  .map(name => fs.readFileSync(path.join(fontAwesome, "css", name), "utf8"))
  .join("\n")
  .replace(/url\(\.\.\/webfonts\/([^/()]+\.woff2)(?:\?[^)]*)?\)/g, (_, filename) => {
    const font = fs.readFileSync(path.join(fontsDir, filename)).toString("base64");
    return `url(data:font/woff2;base64,${font})`;
  });
// daisyUI 官方主题变量（MIT，见 styles/daisyui-themes.css）；与 Tailwind / 图标一起内联进 HTML，
// 保持「不依赖第三方 CDN」的部署方式。页面自身样式的适配层在 index.html 里引用这些变量。
// 真实海景照片（按「季节 + 时段」自动切换的背景），本地托管、随构建拷进 dist/scenes。
// 只拷贝图片，归属说明（CREDITS.md）留仓库即可，不需对外发布。
const scenesSrc = path.join(root, "styles", "scenes");
if (fs.existsSync(scenesSrc)) {
  const scenesDist = path.join(dist, "scenes");
  fs.mkdirSync(scenesDist, { recursive: true });
  for (const name of fs.readdirSync(scenesSrc)) {
    if (/\.jpg$/i.test(name)) fs.copyFileSync(path.join(scenesSrc, name), path.join(scenesDist, name));
  }
}
const daisyThemesCss = fs.readFileSync(path.join(root, "styles", "daisyui-themes.css"), "utf8");
const bundledStyles = `<style>${daisyThemesCss}\n${tailwindCss}\n${fontAwesomeCss}</style>`;
const html = fs.readFileSync(path.join(root, "index.html"), "utf8")
  .replace('<link href="/assets/app.css" rel="stylesheet">', "")
  .replace('<link href="/vendor/fontawesome/css/all.min.css" rel="stylesheet">', "")
  .replace("</head>", `${bundledStyles}\n</head>`);
fs.writeFileSync(path.join(dist, "index.html"), html);

// 静态直发文件（robots.txt / sitemap.xml 等）：原样拷进 dist，Worker 对含 "." 的路径直连静态资源。
const publicSrc = path.join(root, "public");
if (fs.existsSync(publicSrc)) {
  for (const name of fs.readdirSync(publicSrc)) {
    fs.copyFileSync(path.join(publicSrc, name), path.join(dist, name));
  }
}
