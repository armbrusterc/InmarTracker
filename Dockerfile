FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates libjansson4 libxml2 soapysdr0.8-module-rtlsdr soapysdr0.8-module-hackrf \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential cmake pkg-config curl libsoapysdr-dev libjansson-dev libxml2-dev zlib1g-dev
COPY package*.json ./
RUN npm ci --no-audit --no-fund
ARG SCOPE_REV=ea3602e92ba35a061140456013d60d436a40bd33
RUN mkdir /scope && curl -fsSL --retry 3 "https://codeload.github.com/SarahRoseLives/InmarScope/tar.gz/${SCOPE_REV}" -o /tmp/scope.tar.gz \
    && tar -xzf /tmp/scope.tar.gz -C /scope --strip-components=1
COPY tools/dsp/CMakeLists.txt /dsp/CMakeLists.txt
ARG ENABLE_VOICE=false
RUN case "$ENABLE_VOICE" in true|false) ;; *) echo "ENABLE_VOICE must be true or false"; exit 1;; esac
RUN cmake -DENABLE_VOICE=$ENABLE_VOICE -S /dsp -B /libs -DINMARSCOPE=/scope -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /libs -j 3 \
    && cmake -S /scope/third_party/libacars -B /acars -DCMAKE_INSTALL_LIBDIR=lib -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /acars -j 3 && cmake --install /acars && ldconfig
RUN apt-get install -y --no-install-recommends libiio-dev libad9361-dev libusb-1.0-0-dev
ARG PLUTO_REV=0496575e64807ef5b41820bacd7bd3063ef2cd39
RUN mkdir /pluto && curl -fsSL --retry 3 "https://codeload.github.com/pothosware/SoapyPlutoSDR/tar.gz/${PLUTO_REV}" -o /tmp/pluto.tar.gz \
    && tar -xzf /tmp/pluto.tar.gz -C /pluto --strip-components=1 \
    && cmake -S /pluto -B /pluto-build -DCMAKE_BUILD_TYPE=Release \
    && cmake --build /pluto-build -j 3
COPY . .
RUN node tools/check-licenses.mjs /scope /pluto && node browser-assets.mjs
RUN cmake -DENABLE_VOICE=$ENABLE_VOICE -S . -B build -DCMAKE_BUILD_TYPE=Release -DINMARSCOPE=/scope -DJAERO_LIBRARY=/libs/libjaero_dsp.a \
    && cmake --build build -j 3 --target stdc analyze spectrum receiver aero fans \
    && mkdir -p /optional/app/build /optional/usr/src/InmarScope \
    && if [ "$ENABLE_VOICE" = true ]; then \
         cmake --build build -j 3 --target voice && cp build/voice build/voice.enabled /optional/app/build/ && \
         cd /scope && cp --parents -r src/voice/ambe_decoder.* third_party/mbelib /optional/usr/src/InmarScope/ && cd /app; \
       else test ! -f /libs/libmbelib.a && test ! -f build/voice; fi \
    && npm test && npm run test:network

FROM base
LABEL org.opencontainers.image.licenses="GPL-3.0-only"
RUN apt-get update && apt-get install -y --no-install-recommends libiio0 libad9361-0 && rm -rf /var/lib/apt/lists/*
COPY --from=build /pluto-build/libPlutoSDRSupport.so /app/plugins/
ENV SOAPY_SDR_PLUGIN_PATH=/app/plugins
COPY --from=build /usr/local/lib/libacars* /usr/local/lib/
RUN ldconfig && mkdir /data && chown node:node /data
# Preserve build inputs and notices separately from runtime station data.
COPY . /usr/src/inmartracker/
COPY --from=build /scope/LICENSE /usr/src/InmarScope/LICENSE
COPY --from=build /scope/src/dsp/ddc.h /usr/src/InmarScope/src/dsp/
COPY --from=build /optional/ /
COPY --from=build /scope/third_party/jaero_dsp /usr/src/InmarScope/third_party/jaero_dsp
COPY --from=build /scope/third_party/libacars /usr/src/InmarScope/third_party/libacars
COPY --from=build /scope/bandplans/satellite /usr/src/InmarScope/bandplans/satellite
COPY --from=build /scope/bandplans/licenses/inmarsat-sniffer.txt /usr/src/InmarScope/bandplans/licenses/
COPY --from=build /pluto /usr/src/SoapyPlutoSDR
RUN dpkg-query -W -f='${Package}\t${Version}\t${Architecture}\t${source:Package}\t${source:Version}\n' > /usr/src/debian-packages.tsv \
    && for package in $(cut -f1 /usr/src/debian-packages.tsv); do test -s "/usr/share/doc/$package/copyright" || exit 1; done \
    && test -s /usr/local/LICENSE
COPY --from=build /app/node_modules/ws ./node_modules/ws
COPY --from=build /app/node_modules/satellite.js ./node_modules/satellite.js
COPY --from=build /app/build/ui.js /app/build/ui-source.json ./build/
COPY LICENSE NOTICE THIRD_PARTY.md ./
COPY licenses ./licenses
COPY --from=build /app/build/stdc /app/build/spectrum /app/build/analyze /app/build/aero /app/build/fans /app/build/receiver ./build/
COPY *.tsx *.mjs package.json index.html profiles.json ./
RUN node -e "require('fs').unlinkSync('test.mjs')" && build/receiver --drivers | grep -q plutosdr
ENV INMAR_PREBUILT_UI=1 INMAR_DATA_DIR=/data INMAR_CONTAINER=1
USER node
EXPOSE 8787
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s CMD node -e "fetch('http://127.0.0.1:8787/').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.mjs"]
