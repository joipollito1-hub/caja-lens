#!/bin/sh
set -e
mkdir -p /data
if [ -f ./node_modules/prisma/build/index.js ]; then
  node ./node_modules/prisma/build/index.js db push --schema ./prisma/schema.prisma --skip-generate || true
fi
exec node server.js
