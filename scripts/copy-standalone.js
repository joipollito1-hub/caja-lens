const fs = require("fs")
const path = require("path")

const root = path.join(__dirname, "..")
const standalone = path.join(root, ".next", "standalone")
if (!fs.existsSync(standalone)) {
  console.log("No standalone build found, skipping copy.")
  process.exit(0)
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name)
    const d = path.join(dest, entry.name)
    if (entry.isDirectory()) copyDir(s, d)
    else fs.copyFileSync(s, d)
  }
}

const staticSrc = path.join(root, ".next", "static")
const staticDest = path.join(standalone, ".next", "static")
const publicSrc = path.join(root, "public")
const publicDest = path.join(standalone, "public")

if (fs.existsSync(staticSrc)) { copyDir(staticSrc, staticDest); console.log("Copied .next/static") }
if (fs.existsSync(publicSrc)) { copyDir(publicSrc, publicDest); console.log("Copied public") }
console.log("Standalone assets ready.")
