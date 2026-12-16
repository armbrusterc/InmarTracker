#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-only
# Capture an image's source and notices without mounting the live station.
set -eu
image=${1:?Usage: tools/export-licenses.sh image new-output-directory}
dest=${2:?Supply a new output directory}
umask 077
mkdir "$dest"
dest=$(cd "$dest" && pwd)
id=$(docker image inspect --format '{{.Id}}' "$image")
printf '%s\n' "$id" >"$dest/image-id"
docker run --rm --network none --entrypoint sh "$id" -c '
 set -eu
 cd /
 test -s usr/src/debian-packages.tsv
 test -s usr/src/inmartracker/LICENSE
 tar -cf - usr/src usr/share/doc usr/share/common-licenses usr/local/LICENSE usr/local/lib/node_modules opt/yarn-* app/node_modules app/build/ui-source.json
' >"$dest/application-and-notices.tar"
docker run --rm --network none --entrypoint node "$id" -p 'JSON.stringify(process.versions,null,2)' >"$dest/runtime.json"
# Include the exact Node.js source, verified against its published SHA-256.
docker run --rm -i --entrypoint node "$id" --input-type=module >"$dest/node-source.tar.xz.partial" <<'NODE'
import {createHash} from 'node:crypto'
import {pipeline} from 'node:stream/promises'
const url='https://nodejs.org/dist/'+process.version+'/'
const file='node-'+process.version+'.tar.xz'
async function get(name){
 const res=await fetch(url+name,{signal:AbortSignal.timeout(180000)})
 if(!res.ok)throw Error('Node source download failed: '+res.status)
 return res
}
const sums=await (await get('SHASUMS256.txt')).text()
const sum=sums.split('\n').find(line=>line.endsWith('  '+file))?.split(' ')[0]
if(!sum)throw Error('Missing Node checksum')
const hash=createHash('sha256')
const response=await get(file)
await pipeline(response.body,async function*(chunks){
 for await(const chunk of chunks){hash.update(chunk);yield chunk}
},process.stdout)
if(hash.digest('hex')!==sum)throw Error('Node source hash mismatch')
NODE
mv "$dest/node-source.tar.xz.partial" "$dest/node-source.tar.xz"
# Run APT in an ephemeral container. No host directory or Docker socket is
# mounted. Fetch exact source versions, never substitute a newer revision.
docker run --rm -i --user root --entrypoint sh "$id" -s >"$dest/debian-source.tar.partial" <<'SCRIPT'
set -eu
sed -i 's/^Types: deb$/Types: deb-src/' /etc/apt/sources.list.d/debian.sources
apt-get -o APT::Update::Error-Mode=any -o Acquire::Retries=3 update >&2
install -d -m 755 -o _apt /tmp/sources
cd /tmp/sources
awk '{print $4 "=" $5}' /usr/src/debian-packages.tsv | sort -u > required.txt
# Each Debian source identifier is one package=version argument.
set -- $(cat required.txt)
apt-get -o Acquire::Retries=3 source --download-only --only-source "$@" >&2
test "$(find . -name '*.dsc' | wc -l)" -eq "$#"
sha256sum ./* > /tmp/checksums
cp /tmp/checksums SHA256SUMS
tar -cf - .
SCRIPT
mv "$dest/debian-source.tar.partial" "$dest/debian-source.tar"
(cd "$dest" && if command -v sha256sum >/dev/null; then sha256sum *.tar *.tar.xz; else shasum -a 256 *.tar *.tar.xz; fi) >"$dest/SHA256SUMS"
echo "Collected application and Debian source archives for $id. Review docs/Licensing.md before distribution."
