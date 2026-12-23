import { readFileSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import vm from "node:vm";
const root = resolve("kehudaun");
const config = JSON.parse(readFileSync(join(root, "app.json"), "utf8"));
let files = 0;
function check(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) check(p);
    else if (p.endsWith(".json")) {
      JSON.parse(readFileSync(p, "utf8"));
      files++;
    } else if (p.endsWith(".js")) {
      new vm.Script(readFileSync(p, "utf8"), { filename: p });
      files++;
    }
  }
}
check(root);
for (const page of config.pages)
  for (const ext of [".js", ".json", ".wxml", ".wxss"])
    if (!existsSync(join(root, page + ext)))
      throw new Error("缺少小程序页面文件：" + page + ext);
for (const tab of config.tabBar.list)
  for (const key of ["iconPath", "selectedIconPath"])
    if (!existsSync(join(root, tab[key])))
      throw new Error("缺少导航图标：" + tab[key]);
console.log(
  `小程序静态校验通过：${config.pages.length}个页面，${files}份JS/JSON文件。微信开发者工具编译和真机验收需要企业 AppID。`,
);
