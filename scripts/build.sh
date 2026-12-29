#!/usr/bin/env bash
set -euo pipefail
project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$project_root"
rm -rf dist
mkdir -p dist/server dist/.openai
node --input-type=module -e 'import fs from "node:fs"; let src=fs.readFileSync("worker/index.js","utf8").replace("import {page} from ./page.js;",""); src=src.replace("import {page} from "+JSON.stringify("./page.js")+";","").replace("import {page} from "+String.fromCharCode(39)+"./page.js"+String.fromCharCode(39)+";",""); const icons=Object.fromEntries(fs.readdirSync("assets/icons").filter(n=>n.endsWith(".png")).map(n=>[n,fs.readFileSync("assets/icons/"+n).toString("base64")])); fs.writeFileSync("dist/server/index.js","const iconAssets = "+JSON.stringify(icons)+";\nconst page = "+JSON.stringify(fs.readFileSync("worker/page.html","utf8"))+";\nconst geoData = "+fs.readFileSync("worker/geography-data.json","utf8")+";\n"+fs.readFileSync("worker/geography.js","utf8")+";\n"+src);'
cp .openai/hosting.json dist/.openai/hosting.json
cp -r drizzle dist/drizzle
echo Built dist
